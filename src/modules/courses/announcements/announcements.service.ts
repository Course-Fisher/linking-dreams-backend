import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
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
    lessonId: number | undefined,
    targetStudentIds: string[],
  ): Promise<string[]> {
    if (scope === 'student') return targetStudentIds;
    if (scope === 'lesson' && lessonId !== undefined) {
      const sectionId = await this.resolveLessonSectionId(lessonId);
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

  private async resolveLessonSectionId(lessonId: number): Promise<number> {
    const lesson = await this.database.query.lessons.findFirst({
      where: eq(schema.lessons.id, lessonId),
      columns: { sectionId: true },
    });
    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }
    return lesson.sectionId;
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

  async createForLesson(
    lessonId: number,
    createDto: CreateAnnouncementDto,
    session: UserSession,
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.create(courseId, { ...createDto, lessonId }, session);
  }

  async findByLessonForInstructor(
    lessonId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.announcements.findMany({
      where: eq(schema.announcements.lessonId, lessonId),
      orderBy: asc(schema.announcements.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(await this.withRecipientsMany(rows), limit, page);
  }

  async findByLessonsForStudent(lessonIds: number[], studentId: string) {
    if (lessonIds.length === 0) return [];
    const rows = await this.database
      .select({
        id: schema.announcements.id,
        courseId: schema.announcements.courseId,
        sectionId: schema.announcements.sectionId,
        lessonId: schema.announcements.lessonId,
        scope: schema.announcements.scope,
        title: schema.announcements.title,
        content: schema.announcements.content,
        url: schema.announcements.url,
        publishedAt: schema.announcements.publishedAt,
        expiresAt: schema.announcements.expiresAt,
        createdAt: schema.announcements.createdAt,
      })
      .from(schema.announcements)
      .where(
        and(
          inArray(schema.announcements.lessonId, lessonIds),
          eq(schema.announcements.isPublished, true),
          sql`(${schema.announcements.expiresAt} IS NULL OR ${schema.announcements.expiresAt} > NOW())`,
          or(
            eq(schema.announcements.scope, 'lesson'),
            and(
              eq(schema.announcements.scope, 'student'),
              this.recipientExists(studentId),
            ),
          ),
        ),
      )
      .orderBy(asc(schema.announcements.createdAt));
    return rows;
  }

  async create(
    courseId: number,
    createDto: CreateAnnouncementDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const { isPublished, studentIds, lessonId, studentId, ...rest } = createDto;
    if (!lessonId) {
      throw new BadRequestException('lessonId is required');
    }
    await this.assertLessonInCourse(lessonId, courseId);

    const targetStudentIds = this.targetStudentIds({ studentIds, studentId });
    const scope = targetStudentIds.length ? 'student' : 'lesson';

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
        lessonId,
        studentId: null,
        scope,
        isPublished: isPublished ?? false,
        publishedAt,
        expiresAt: createDto.expiresAt ? new Date(createDto.expiresAt) : null,
      })
      .returning();

    if (newAnnouncement) {
      if (scope === 'student') {
        await this.database.insert(schema.announcementRecipients).values(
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
          lessonId,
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

  async findOne(announcementId: number, session: UserSession) {
    const announcement = await this.database.query.announcements.findFirst({
      where: and(
        eq(schema.announcements.id, announcementId),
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
        url: true,
        publishedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    const allowed =
      announcement.scope === 'student'
        ? await this.isRecipient(announcement.id, session.user.id)
        : announcement.lessonId
          ? await this.studentAccess.hasLessonAccess(
              announcement.lessonId,
              announcement.courseId,
              session.user.id,
            )
          : true;
    if (!allowed) {
      throw new NotFoundException();
    }

    const { studentId: _studentId, ...publicAnnouncement } = announcement;
    return publicAnnouncement;
  }

  async findOneForAdmin(announcementId: number) {
    const announcement = await this.database.query.announcements.findFirst({
      where: eq(schema.announcements.id, announcementId),
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    const [withRecipients] = await this.withRecipientsMany([announcement]);
    return withRecipients;
  }

  async update(
    announcementId: number,
    updateDto: UpdateAnnouncementDto,
    session: UserSession,
  ) {
    const current = await this.database.query.announcements.findFirst({
      where: eq(schema.announcements.id, announcementId),
    });
    if (!current) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.assertCourseOwnership(
      current.courseId,
      session,
    );

    const {
      isPublished,
      expiresAt,
      lessonId,
      studentIds,
      studentId,
      ...fields
    } = updateDto;
    if (lessonId !== undefined) {
      await this.assertLessonInCourse(lessonId, current.courseId);
    }

    let publishedAt = current.publishedAt;
    if (isPublished === true && !current.publishedAt) {
      publishedAt = new Date();
    } else if (isPublished === false) {
      publishedAt = null;
    }

    const targetingChanged =
      studentIds !== undefined || studentId !== undefined;
    const targetStudentIds = targetingChanged
      ? this.targetStudentIds({ studentIds, studentId })
      : [];
    const newScope = targetingChanged
      ? targetStudentIds.length
        ? ('student' as const)
        : ('lesson' as const)
      : undefined;

    const [updated] = await this.database
      .update(schema.announcements)
      .set({
        ...fields,
        ...(lessonId !== undefined && { lessonId }),
        ...(newScope && { scope: newScope }),
        ...(isPublished !== undefined && { isPublished }),
        ...(publishedAt !== current.publishedAt && { publishedAt }),
        ...(expiresAt && { expiresAt: new Date(expiresAt) }),
      })
      .where(eq(schema.announcements.id, announcementId))
      .returning();

    if (targetingChanged) {
      await this.setRecipients(
        current.courseId,
        announcementId,
        targetStudentIds,
      );
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return withRecipients;
  }

  async remove(announcementId: number, session: UserSession) {
    const current = await this.database.query.announcements.findFirst({
      where: eq(schema.announcements.id, announcementId),
    });
    if (!current) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.assertCourseOwnership(
      current.courseId,
      session,
    );

    await this.database
      .delete(schema.announcements)
      .where(eq(schema.announcements.id, announcementId));

    return { success: true };
  }
}
