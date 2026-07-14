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

  private recipientExists(studentId: string): SQL {
    return sql`EXISTS (SELECT 1 FROM ${schema.announcementRecipients} WHERE ${schema.announcementRecipients.announcementId} = ${schema.announcements.id} AND ${schema.announcementRecipients.studentId} = ${studentId})`;
  }

  private targetStudentIds(dto: {
    studentIds?: string[];
    studentId?: string;
  }): string[] {
    if (dto.studentIds?.length) return [...new Set(dto.studentIds)];
    return dto.studentId ? [dto.studentId] : [];
  }

  private async setRecipients(
    courseId: number,
    announcementId: number,
    studentIds: string[],
  ) {
    const enrolled = await this.studentAccess.getEnrolledStudentIds(
      courseId,
      studentIds,
    );
    const notEnrolled = studentIds.filter((id) => !enrolled.has(id));
    if (notEnrolled.length) {
      throw new ForbiddenException(
        'One or more target students are not enrolled in this course',
      );
    }
    await this.database
      .delete(schema.announcementRecipients)
      .where(eq(schema.announcementRecipients.announcementId, announcementId));
    if (studentIds.length) {
      await this.database
        .insert(schema.announcementRecipients)
        .values(studentIds.map((studentId) => ({ announcementId, studentId })));
    }
  }

  private async isRecipient(
    announcementId: number,
    studentId: string,
  ): Promise<boolean> {
    const row = await this.database.query.announcementRecipients.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.announcementRecipients.announcementId, announcementId),
        eq(schema.announcementRecipients.studentId, studentId),
      ),
    });
    return Boolean(row);
  }

  private async withRecipientsMany<T extends { id: number }>(
    rows: T[],
  ): Promise<(T & { recipientIds: string[] })[]> {
    if (rows.length === 0) return [];
    const recs = await this.database
      .select({
        announcementId: schema.announcementRecipients.announcementId,
        studentId: schema.announcementRecipients.studentId,
      })
      .from(schema.announcementRecipients)
      .where(
        inArray(
          schema.announcementRecipients.announcementId,
          rows.map((r) => r.id),
        ),
      );
    const byAnnouncement = new Map<number, string[]>();
    for (const rec of recs) {
      const list = byAnnouncement.get(rec.announcementId);
      if (list) list.push(rec.studentId);
      else byAnnouncement.set(rec.announcementId, [rec.studentId]);
    }
    return rows.map((r) => ({
      ...r,
      recipientIds: byAnnouncement.get(r.id) ?? [],
    }));
  }

  private async resolveNotifyStudentIds(
    courseId: number,
    scope: string,
    sectionId: number | undefined,
    targetStudentIds: string[],
  ): Promise<string[]> {
    if (scope === 'student') return targetStudentIds;
    if (scope === 'section' && sectionId !== undefined) {
      return this.studentAccess.getSectionAudienceStudentIds(
        sectionId,
        courseId,
      );
    }
    const rows = await this.database
      .select({ studentId: schema.enrollments.studentId })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.courseId, courseId));
    return rows.map((r) => r.studentId);
  }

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
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const { isPublished, studentIds, sectionId, lessonId, studentId, ...rest } =
      createDto;
    if (sectionId !== undefined) {
      await this.assertSectionInCourse(sectionId, courseId);
    }
    if (lessonId !== undefined) {
      await this.assertLessonInCourse(lessonId, courseId);
    }

    const targetStudentIds = this.targetStudentIds({ studentIds, studentId });
    const scope = targetStudentIds.length
      ? 'student'
      : lessonId
        ? 'lesson'
        : sectionId
          ? 'section'
          : 'course';

    if (scope === 'student') {
      const enrolled = await this.studentAccess.getEnrolledStudentIds(
        courseId,
        targetStudentIds,
      );
      const notEnrolled = targetStudentIds.filter((id) => !enrolled.has(id));
      if (notEnrolled.length) {
        throw new ForbiddenException(
          'One or more target students are not enrolled in this course',
        );
      }
    }

    const publishedAt = isPublished ? new Date() : null;

    const [newAnnouncement] = await this.database
      .insert(schema.announcements)
      .values({
        ...rest,
        courseId,
        sectionId: scope === 'section' ? sectionId : null,
        lessonId: scope === 'lesson' ? lessonId : null,
        studentId: null,
        scope,
        isPublished: isPublished ?? false,
        publishedAt,
        expiresAt: createDto.expiresAt ? new Date(createDto.expiresAt) : null,
      })
      .returning();

    if (newAnnouncement) {
      if (scope === 'student') {
        await this.database
          .insert(schema.announcementRecipients)
          .values(
            targetStudentIds.map((studentId) => ({
              announcementId: newAnnouncement.id,
              studentId,
            })),
          );
      }

      const [course, notifyStudentIds] = await Promise.all([
        this.database.query.courses.findFirst({
          where: eq(schema.courses.id, courseId),
        }),
        this.resolveNotifyStudentIds(
          courseId,
          scope,
          sectionId,
          targetStudentIds,
        ),
      ]);

      this.eventEmitter.emit('announcement.created', {
        announcementId: newAnnouncement.id,
        courseId: courseId,
        courseTitle: course?.title || 'course',
        announcementTitle: newAnnouncement.title,
        studentIds: notifyStudentIds,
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

    return paginate(
      await this.withRecipientsMany(announcements),
      limit,
      page,
    );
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
      const ok = await this.studentAccess.hasSectionAccess(
        params.sectionId,
        courseId,
        viewerStudentId,
      );
      if (!ok) {
        throw new ForbiddenException(
          'You must be enrolled in this section to view its announcements',
        );
      }
      conditions.push(eq(schema.announcements.sectionId, params.sectionId));
    } else if (params.lessonId !== undefined) {
      const ok = await this.studentAccess.hasLessonAccess(
        params.lessonId,
        courseId,
        viewerStudentId,
      );
      if (!ok) {
        throw new ForbiddenException(
          'You must be enrolled in this section to view its announcements',
        );
      }
      conditions.push(eq(schema.announcements.lessonId, params.lessonId));
    } else {
      const accessibleSectionIds =
        await this.studentAccess.getAccessibleSectionIds(
          courseId,
          viewerStudentId,
        );
      const disjuncts: SQL[] = [
        eq(schema.announcements.scope, 'course'),
        and(
          eq(schema.announcements.scope, 'student'),
          this.recipientExists(viewerStudentId),
        )!,
      ];
      if (accessibleSectionIds.length) {
        disjuncts.push(
          and(
            eq(schema.announcements.scope, 'section'),
            inArray(schema.announcements.sectionId, accessibleSectionIds),
          )!,
        );
      }
      conditions.push(or(...disjuncts)!);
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

    if (viewerStudentId !== undefined) {
      const allowed =
        announcement.scope === 'student'
          ? await this.isRecipient(announcement.id, viewerStudentId)
          : announcement.scope === 'section' && announcement.sectionId
            ? await this.studentAccess.hasSectionAccess(
                announcement.sectionId,
                courseId,
                viewerStudentId,
              )
            : announcement.scope === 'lesson' && announcement.lessonId
              ? await this.studentAccess.hasLessonAccess(
                  announcement.lessonId,
                  courseId,
                  viewerStudentId,
                )
              : true;
      if (!allowed) {
        throw new NotFoundException();
      }
    }

    const { studentId: _studentId, ...publicAnnouncement } = announcement;
    return publicAnnouncement;
  }

  async findOneForInstructor(
    announcementId: number,
    courseId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const announcement = await this.database.query.announcements.findFirst({
      where: and(
        eq(schema.announcements.id, announcementId),
        eq(schema.announcements.courseId, courseId),
      ),
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    const [withRecipients] = await this.withRecipientsMany([announcement]);
    return withRecipients;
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

    const [withRecipients] = await this.withRecipientsMany([announcement]);
    return withRecipients;
  }

  async update(
    announcementId: number,
    courseId: number,
    updateDto: UpdateAnnouncementDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const {
      isPublished,
      expiresAt,
      sectionId,
      lessonId,
      studentIds,
      studentId,
      ...fields
    } = updateDto;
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

    const wantsStudentScope =
      studentIds !== undefined || studentId !== undefined;
    const targetStudentIds = wantsStudentScope
      ? this.targetStudentIds({ studentIds, studentId })
      : [];

    const [updated] = await this.database
      .update(schema.announcements)
      .set({
        ...fields,
        ...(sectionId !== undefined && {
          sectionId,
          lessonId: null,
          studentId: null,
          scope: 'section' as const,
        }),
        ...(lessonId !== undefined && {
          lessonId,
          sectionId: null,
          studentId: null,
          scope: 'lesson' as const,
        }),
        ...(wantsStudentScope && {
          scope: 'student' as const,
          sectionId: null,
          lessonId: null,
          studentId: null,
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

    if (wantsStudentScope) {
      await this.setRecipients(courseId, announcementId, targetStudentIds);
    } else if (sectionId !== undefined || lessonId !== undefined) {
      await this.database
        .delete(schema.announcementRecipients)
        .where(eq(schema.announcementRecipients.announcementId, announcementId));
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return withRecipients;
  }

  async remove(announcementId: number, courseId: number, session: UserSession) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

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
