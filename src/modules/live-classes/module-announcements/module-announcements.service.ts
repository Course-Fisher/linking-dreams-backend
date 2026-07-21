import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { CreateModuleAnnouncementDto } from './dto/create-module-announcement.dto';
import { UpdateModuleAnnouncementDto } from './dto/update-module-announcement.dto';

@Injectable()
export class ModuleAnnouncementsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly courseModulesService: CourseModulesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private recipientExists(studentId: string): SQL {
    return sql`EXISTS (SELECT 1 FROM ${schema.moduleAnnouncementRecipients} WHERE ${schema.moduleAnnouncementRecipients.announcementId} = ${schema.moduleAnnouncements.id} AND ${schema.moduleAnnouncementRecipients.studentId} = ${studentId})`;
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
      .delete(schema.moduleAnnouncementRecipients)
      .where(
        eq(schema.moduleAnnouncementRecipients.announcementId, announcementId),
      );
    if (studentIds.length) {
      await this.database
        .insert(schema.moduleAnnouncementRecipients)
        .values(studentIds.map((studentId) => ({ announcementId, studentId })));
    }
  }

  private async withRecipientsMany<T extends { id: number }>(rows: T[]) {
    if (rows.length === 0) return [];
    const recs = await this.database
      .select({
        announcementId: schema.moduleAnnouncementRecipients.announcementId,
        studentId: schema.moduleAnnouncementRecipients.studentId,
      })
      .from(schema.moduleAnnouncementRecipients)
      .where(
        inArray(
          schema.moduleAnnouncementRecipients.announcementId,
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

  private async isRecipient(announcementId: number, studentId: string) {
    const row =
      await this.database.query.moduleAnnouncementRecipients.findFirst({
        columns: { id: true },
        where: and(
          eq(
            schema.moduleAnnouncementRecipients.announcementId,
            announcementId,
          ),
          eq(schema.moduleAnnouncementRecipients.studentId, studentId),
        ),
      });
    return Boolean(row);
  }

  async create(
    moduleId: number,
    dto: CreateModuleAnnouncementDto,
    session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const { studentIds = [], isPublished, expiresAt, ...rest } = dto;
    const scope = studentIds.length ? 'student' : 'module';

    if (scope === 'student') {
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
    }

    const [announcement] = await this.database
      .insert(schema.moduleAnnouncements)
      .values({
        ...rest,
        moduleId,
        courseId,
        scope,
        isPublished: isPublished ?? false,
        publishedAt: isPublished ? new Date() : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      })
      .returning();

    if (scope === 'student') {
      await this.database.insert(schema.moduleAnnouncementRecipients).values(
        studentIds.map((studentId) => ({
          announcementId: announcement.id,
          studentId,
        })),
      );
    }

    this.eventEmitter.emit('module.announcement.created', {
      announcementId: announcement.id,
      moduleId,
      courseId,
      title: announcement.title,
      studentIds:
        scope === 'student'
          ? studentIds
          : await this.studentAccess.getModuleAudienceStudentIds(
              moduleId,
              courseId,
            ),
    });

    return { ...announcement, recipientIds: studentIds };
  }

  async findAllForInstructor(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const rows = await this.database.query.moduleAnnouncements.findMany({
      where: eq(schema.moduleAnnouncements.moduleId, moduleId),
      orderBy: asc(schema.moduleAnnouncements.createdAt),
    });
    return this.withRecipientsMany(rows);
  }

  async findAllForStudent(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    const hasAccess = await this.studentAccess.hasModuleAccess(
      moduleId,
      courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }

    return this.database
      .select()
      .from(schema.moduleAnnouncements)
      .where(
        and(
          eq(schema.moduleAnnouncements.moduleId, moduleId),
          eq(schema.moduleAnnouncements.isPublished, true),
          sql`(${schema.moduleAnnouncements.expiresAt} IS NULL OR ${schema.moduleAnnouncements.expiresAt} > NOW())`,
          sql`(${schema.moduleAnnouncements.scope} = 'module' OR ${this.recipientExists(session.user.id)})`,
        ),
      )
      .orderBy(asc(schema.moduleAnnouncements.createdAt));
  }

  async findOne(announcementId: number, session: UserSession) {
    const announcement =
      await this.database.query.moduleAnnouncements.findFirst({
        where: eq(schema.moduleAnnouncements.id, announcementId),
      });
    if (!announcement) throw new NotFoundException('Announcement not found');

    if (
      await this.courseOwnership.validateCourseOwnership(
        announcement.courseId,
        session,
      )
    ) {
      const [withRecipients] = await this.withRecipientsMany([announcement]);
      return withRecipients;
    }

    if (!announcement.isPublished)
      throw new NotFoundException('Announcement not found');
    const hasAccess = await this.studentAccess.hasModuleAccess(
      announcement.moduleId,
      announcement.courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }
    if (
      announcement.scope === 'student' &&
      !(await this.isRecipient(announcementId, session.user.id))
    ) {
      throw new NotFoundException('Announcement not found');
    }
    return announcement;
  }

  async update(
    announcementId: number,
    dto: UpdateModuleAnnouncementDto,
    session: UserSession,
  ) {
    const current = await this.database.query.moduleAnnouncements.findFirst({
      where: eq(schema.moduleAnnouncements.id, announcementId),
    });
    if (!current) throw new NotFoundException('Announcement not found');
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    const { studentIds, isPublished, expiresAt, ...rest } = dto;
    const targetingChanged = studentIds !== undefined;
    const newScope = targetingChanged
      ? studentIds.length
        ? ('student' as const)
        : ('module' as const)
      : undefined;

    let publishedAt = current.publishedAt;
    if (isPublished === true && !current.publishedAt) publishedAt = new Date();
    else if (isPublished === false) publishedAt = null;

    const [updated] = await this.database
      .update(schema.moduleAnnouncements)
      .set({
        ...rest,
        ...(newScope && { scope: newScope }),
        ...(isPublished !== undefined && { isPublished }),
        ...(publishedAt !== current.publishedAt && { publishedAt }),
        ...(expiresAt !== undefined && {
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        }),
      })
      .where(eq(schema.moduleAnnouncements.id, announcementId))
      .returning();

    if (targetingChanged) {
      await this.setRecipients(
        current.courseId,
        announcementId,
        studentIds ?? [],
      );
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return withRecipients;
  }

  async remove(announcementId: number, session: UserSession) {
    const current = await this.database.query.moduleAnnouncements.findFirst({
      where: eq(schema.moduleAnnouncements.id, announcementId),
    });
    if (!current) throw new NotFoundException('Announcement not found');
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    await this.database
      .delete(schema.moduleAnnouncements)
      .where(eq(schema.moduleAnnouncements.id, announcementId));

    return { success: true };
  }
}
