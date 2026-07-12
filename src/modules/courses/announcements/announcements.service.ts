import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface AnnouncementsQueryParams {
  type?: 'announcement' | 'review' | 'enrollment' | 'course_published';
  sectionId?: number;
  lessonId?: number;
  page?: number;
  limit?: number;
}

@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async assertSectionInCourse(sectionId: number, courseId: number) {
    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
      ),
      columns: { id: true },
    });
    if (!section) {
      throw new BadRequestException('Section does not belong to this course');
    }
  }

  private async assertLessonInCourse(lessonId: number, courseId: number) {
    const lesson = await this.database.query.lessons.findFirst({
      where: eq(schema.lessons.id, lessonId),
      columns: { id: true },
      with: { section: { columns: { courseId: true } } },
    });
    if (!lesson || lesson.section.courseId !== courseId) {
      throw new BadRequestException('Lesson does not belong to this course');
    }
  }

  private async resolveSectionCourseId(sectionId: number): Promise<number> {
    const section = await this.database.query.sections.findFirst({
      where: eq(schema.sections.id, sectionId),
      columns: { courseId: true },
    });
    if (!section) {
      throw new NotFoundException('Section not found');
    }
    return section.courseId;
  }

  async createForSection(
    sectionId: number,
    createDto: CreateAnnouncementDto,
    session: UserSession,
  ) {
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.create(courseId, { ...createDto, sectionId }, session);
  }

  async findBySectionForStaff(
    sectionId: number,
    session: UserSession,
    params: Omit<AnnouncementsQueryParams, 'sectionId'>,
  ) {
    const courseId = await this.resolveSectionCourseId(sectionId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );
    return this.findAllByCourse(courseId, { ...params, sectionId });
  }

  async create(
    courseId: number,
    createDto: CreateAnnouncementDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(
      courseId,
      session,
    );

    const { isPublished, studentIds, sectionId, lessonId, studentId, ...rest } =
      createDto;
    if (sectionId !== undefined) {
      await this.assertSectionInCourse(sectionId, courseId);
    }
    if (lessonId !== undefined) {
      await this.assertLessonInCourse(lessonId, courseId);
    }
    if (studentId !== undefined) {
      const enrolled = await this.studentAccess.isEnrolled(courseId, studentId);
      if (!enrolled) {
        throw new ForbiddenException('Student is not enrolled in this course');
      }
    }
    const scope = studentId
      ? 'student'
      : lessonId
        ? 'lesson'
        : sectionId
          ? 'section'
          : 'course';
    const publishedAt = isPublished ? new Date() : null;

    const [newAnnouncement] = await this.database
      .insert(schema.announcements)
      .values({
        ...rest,
        courseId,
        sectionId: scope === 'section' ? sectionId : null,
        lessonId: scope === 'lesson' ? lessonId : null,
        studentId: scope === 'student' ? studentId : null,
        scope,
        isPublished: isPublished ?? false,
        publishedAt,
        expiresAt: createDto.expiresAt ? new Date(createDto.expiresAt) : null,
      })
      .returning();

    if (newAnnouncement) {
      const notifyIds = studentIds?.length
        ? studentIds
        : studentId
          ? [studentId]
          : undefined;
      const targetIds = new Set(notifyIds);
      const enrollmentConditions = notifyIds?.length
        ? and(
            eq(schema.enrollments.courseId, courseId),
            inArray(schema.enrollments.studentId, [...targetIds]),
          )
        : eq(schema.enrollments.courseId, courseId);

      const [course, enrollments] = await Promise.all([
        this.database.query.courses.findFirst({
          where: eq(schema.courses.id, courseId),
        }),
        this.database
          .select({ studentId: schema.enrollments.studentId })
          .from(schema.enrollments)
          .where(enrollmentConditions),
      ]);

      this.eventEmitter.emit('announcement.created', {
        announcementId: newAnnouncement.id,
        courseId: courseId,
        courseTitle: course?.title || 'course',
        announcementTitle: newAnnouncement.title,
        studentIds: enrollments.map((e) => e.studentId),
      });
    }

    return newAnnouncement;
  }

  async findAllByCourse(courseId: number, params: AnnouncementsQueryParams) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.announcements.courseId, courseId),
    ];
    if (params.sectionId !== undefined) {
      conditions.push(eq(schema.announcements.sectionId, params.sectionId));
    }
    if (params.lessonId !== undefined) {
      conditions.push(eq(schema.announcements.lessonId, params.lessonId));
    }
    const whereCondition = and(...conditions);

    const announcements = await this.database.query.announcements.findMany({
      where: whereCondition,
      orderBy: desc(schema.announcements.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(announcements, limit, page);
  }

  async findAllByCourseForUser(
    courseId: number,
    viewerStudentId: string,
    params: AnnouncementsQueryParams,
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: SQL[] = [
      eq(schema.announcements.courseId, courseId),
      eq(schema.announcements.isPublished, true),
      sql`(${schema.announcements.expiresAt} IS NULL OR ${schema.announcements.expiresAt} > NOW())`,
    ];
    if (params.sectionId !== undefined) {
      conditions.push(eq(schema.announcements.sectionId, params.sectionId));
    } else if (params.lessonId !== undefined) {
      conditions.push(eq(schema.announcements.lessonId, params.lessonId));
    } else {
      conditions.push(
        or(
          eq(schema.announcements.scope, 'course'),
          and(
            eq(schema.announcements.scope, 'student'),
            eq(schema.announcements.studentId, viewerStudentId),
          ),
        )!,
      );
    }

    const announcements = await this.database.query.announcements.findMany({
      where: and(...conditions),
      columns: {
        id: true,
        courseId: true,
        sectionId: true,
        lessonId: true,
        scope: true,
        title: true,
        content: true,
        publishedAt: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: desc(schema.announcements.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(announcements, limit, page);
  }

  async findOne(
    announcementId: number,
    courseId: number,
    viewerStudentId?: string,
  ) {
    const announcement = await this.database.query.announcements.findFirst({
      where: and(
        eq(schema.announcements.id, announcementId),
        eq(schema.announcements.courseId, courseId),
        eq(schema.announcements.isPublished, true),
      ),
      columns: {
        id: true,
        courseId: true,
        sectionId: true,
        lessonId: true,
        studentId: true,
        scope: true,
        title: true,
        content: true,
        publishedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    if (
      viewerStudentId !== undefined &&
      announcement.scope === 'student' &&
      announcement.studentId !== viewerStudentId
    ) {
      throw new NotFoundException();
    }

    const { studentId: _studentId, ...publicAnnouncement } = announcement;
    return publicAnnouncement;
  }

  async findOneForInstructor(
    announcementId: number,
    courseId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(
      courseId,
      session,
    );

    const announcement = await this.database.query.announcements.findFirst({
      where: and(
        eq(schema.announcements.id, announcementId),
        eq(schema.announcements.courseId, courseId),
      ),
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    return announcement;
  }

  async findOneForAdmin(announcementId: number, courseId: number) {
    const announcement = await this.database.query.announcements.findFirst({
      where: and(
        eq(schema.announcements.id, announcementId),
        eq(schema.announcements.courseId, courseId),
      ),
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    return announcement;
  }

  async update(
    announcementId: number,
    courseId: number,
    updateDto: UpdateAnnouncementDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(
      courseId,
      session,
    );

    const { isPublished, expiresAt, sectionId, lessonId, ...rest } = updateDto;
    if (sectionId !== undefined) {
      await this.assertSectionInCourse(sectionId, courseId);
    }
    if (lessonId !== undefined) {
      await this.assertLessonInCourse(lessonId, courseId);
    }

    const current = await this.database.query.announcements.findFirst({
      where: eq(schema.announcements.id, announcementId),
      columns: { isPublished: true, publishedAt: true },
    });

    let publishedAt = current?.publishedAt;
    if (isPublished === true && !current?.publishedAt) {
      publishedAt = new Date();
    } else if (isPublished === false) {
      publishedAt = null;
    }

    const { studentIds: _studentIds, studentId, ...fields } = rest;

    const [updated] = await this.database
      .update(schema.announcements)
      .set({
        ...fields,
        ...(sectionId !== undefined && {
          sectionId,
          scope: 'section' as const,
        }),
        ...(lessonId !== undefined && {
          lessonId,
          scope: 'lesson' as const,
        }),
        ...(studentId !== undefined && {
          studentId,
          scope: 'student' as const,
        }),
        ...(isPublished !== undefined && { isPublished }),
        ...(publishedAt && { publishedAt }),
        ...(expiresAt && { expiresAt: new Date(expiresAt) }),
      })
      .where(eq(schema.announcements.id, announcementId))
      .returning();

    if (!updated || updated.courseId !== courseId) {
      throw new NotFoundException();
    }

    return updated;
  }

  async remove(announcementId: number, courseId: number, session: UserSession) {
    await this.courseOwnershipService.assertCourseOwnership(
      courseId,
      session,
    );

    const [deleted] = await this.database
      .delete(schema.announcements)
      .where(eq(schema.announcements.id, announcementId))
      .returning();

    if (!deleted || deleted.courseId !== courseId) {
      throw new NotFoundException();
    }

    return { success: true };
  }
}
