import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';

interface AnnouncementsQueryParams {
  type?: 'announcement' | 'review' | 'enrollment' | 'course_published';
  page?: number;
  limit?: number;
}

@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(
    courseId: number,
    createDto: CreateAnnouncementDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const { isPublished, studentIds, ...rest } = createDto;
    const publishedAt = isPublished ? new Date() : null;

    const [newAnnouncement] = await this.database
      .insert(schema.announcements)
      .values({
        ...rest,
        courseId,
        isPublished: isPublished ?? false,
        publishedAt,
        expiresAt: createDto.expiresAt ? new Date(createDto.expiresAt) : null,
      })
      .returning();

    if (newAnnouncement) {
      const targetIds = new Set(studentIds);
      const enrollmentConditions = studentIds?.length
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
    params: AnnouncementsQueryParams,
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const announcements = await this.database.query.announcements.findMany({
      where: and(
        eq(schema.announcements.courseId, courseId),
        eq(schema.announcements.isPublished, true),
        sql`(${schema.announcements.expiresAt} IS NULL OR ${schema.announcements.expiresAt} > NOW())`,
      ),
      columns: {
        id: true,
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

  async findOne(announcementId: number, courseId: number) {
    const announcement = await this.database.query.announcements.findFirst({
      where: and(
        eq(schema.announcements.id, announcementId),
        eq(schema.announcements.courseId, courseId),
        eq(schema.announcements.isPublished, true),
      ),
    });

    if (!announcement) {
      throw new NotFoundException();
    }

    return announcement;
  }

  async findOneForInstructor(
    announcementId: number,
    courseId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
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
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const { isPublished, expiresAt, ...rest } = updateDto;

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

    const [updated] = await this.database
      .update(schema.announcements)
      .set({
        ...rest,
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
    await this.courseOwnershipService.validateCourseOwnership(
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
