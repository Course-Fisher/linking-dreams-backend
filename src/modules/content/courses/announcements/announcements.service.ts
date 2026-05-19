import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, lt, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '../../../../common/database/database-connection';
import { schema } from '../../../../common/database/schema';
import { cursorPage } from '../../../../common/utils/pagination.util';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CourseOwnershipService } from '../../../../common/shared/course-ownership.service';

interface AnnouncementsQueryParams {
  type?: 'announcement' | 'review' | 'enrollment' | 'course_published';
  cursor?: string;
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

    const { isPublished, ...rest } = createDto;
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
      const [course, enrollments] = await Promise.all([
        this.database.query.courses.findFirst({
          where: eq(schema.courses.id, courseId),
        }),
        this.database
          .select({ studentId: schema.enrollments.studentId })
          .from(schema.enrollments)
          .where(eq(schema.enrollments.courseId, courseId)),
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
    const { cursor, limit = 10 } = params;

    const conditions: (SQL | undefined)[] = [
      eq(schema.announcements.courseId, courseId),
    ];
    if (cursor)
      conditions.push(lt(schema.announcements.createdAt, new Date(cursor)));
    const whereCondition = and(...conditions);

    const announcements = await this.database.query.announcements.findMany({
      where: whereCondition,
      orderBy: desc(schema.announcements.createdAt),
      limit: limit + 1,
    });

    return cursorPage(announcements, limit, 'createdAt');
  }

  async findOneForStudent(announcementId: number, courseId: number) {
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
