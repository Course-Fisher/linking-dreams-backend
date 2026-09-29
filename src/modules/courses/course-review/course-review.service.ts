import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { asc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { StudentCourseAccessService } from '@shared/student-course-access.service';

@Injectable()
export class CourseReviewService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  async getThread(courseId: number) {
    return this.database.query.courseReviewEvents.findMany({
      where: eq(schema.courseReviewEvents.courseId, courseId),
      orderBy: [asc(schema.courseReviewEvents.createdAt)],
      with: {
        author: { columns: { name: true } },
      },
    });
  }

  async submitForReview(
    courseId: number,
    authorId: string,
    authorRole: 'admin' | 'instructor',
  ) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { status: true, title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.status === 'pending') {
      throw new ConflictException('Course has already been submitted');
    }

    await this.database.transaction(async (tx) => {
      await tx
        .update(schema.courses)
        .set({ status: 'pending', updatedAt: new Date() })
        .where(eq(schema.courses.id, courseId));

      await tx.insert(schema.courseReviewEvents).values({
        courseId,
        authorId,
        authorRole,
        message: 'Submitted for review',
      });
    });

    this.eventEmitter.emit('course.review.submitted', {
      courseId,
      title: course.title,
      teacherId: course.teacherId,
    });

    return { message: 'Course submitted for review' };
  }

  async postFeedback(
    courseId: number,
    authorId: string,
    authorRole: 'admin' | 'instructor',
    message: string,
  ) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const [event] = await this.database
      .insert(schema.courseReviewEvents)
      .values({ courseId, authorId, authorRole, message })
      .returning();

    this.eventEmitter.emit('course.review.replied', {
      courseId,
      title: course.title,
      teacherId: course.teacherId,
      authorRole,
      message,
    });

    return event;
  }

  async setSplit(courseId: number, authorId: string, percentage: number) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const formatted = percentage.toFixed(2);

    const [updated] = await this.database.transaction(async (tx) => {
      const rows = await tx
        .update(schema.courses)
        .set({ splitPercentage: formatted, updatedAt: new Date() })
        .where(eq(schema.courses.id, courseId))
        .returning();

      await tx.insert(schema.courseReviewEvents).values({
        courseId,
        authorId,
        authorRole: 'admin',
        message: `Revenue split set to ${formatted}%`,
      });

      return rows;
    });

    return updated;
  }

  async requestChanges(courseId: number, authorId: string, message: string) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { status: true, title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.status !== 'pending') {
      throw new ConflictException('Course is not awaiting review');
    }

    await this.database.transaction(async (tx) => {
      await tx
        .update(schema.courses)
        .set({ status: 'draft', updatedAt: new Date() })
        .where(eq(schema.courses.id, courseId));

      await tx.insert(schema.courseReviewEvents).values({
        courseId,
        authorId,
        authorRole: 'admin',
        message,
      });
    });

    this.eventEmitter.emit('course.review.changes_requested', {
      courseId,
      title: course.title,
      teacherId: course.teacherId,
      message,
    });

    return { message: 'Changes requested' };
  }

  async reject(courseId: number, authorId: string, message: string) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { status: true, title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.status !== 'pending') {
      throw new ConflictException('Course is not awaiting review');
    }

    await this.database.transaction(async (tx) => {
      await tx
        .update(schema.courses)
        .set({ status: 'rejected', updatedAt: new Date() })
        .where(eq(schema.courses.id, courseId));

      await tx.insert(schema.courseReviewEvents).values({
        courseId,
        authorId,
        authorRole: 'admin',
        message,
      });
    });

    this.eventEmitter.emit('course.rejected', {
      courseId,
      title: course.title,
      teacherId: course.teacherId,
      reason: message,
    });

    return { message: 'Course rejected' };
  }

  async publish(courseId: number, authorId: string) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { splitPercentage: true, isPublished: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.splitPercentage === null) {
      throw new ConflictException(
        'Agree on a revenue split before publishing this course',
      );
    }

    const [updated] = await this.database.transaction(async (tx) => {
      const rows = await tx
        .update(schema.courses)
        .set({ status: 'reviewed', isPublished: true, updatedAt: new Date() })
        .where(eq(schema.courses.id, courseId))
        .returning();

      await tx.insert(schema.courseReviewEvents).values({
        courseId,
        authorId,
        authorRole: 'admin',
        message: 'Course approved and published',
      });

      return rows;
    });

    if (!course.isPublished) {
      const studentIds =
        await this.studentAccess.getCourseAudienceStudentIds(courseId);

      this.eventEmitter.emit('course.published', {
        courseId,
        teacherId: updated.teacherId,
        title: updated.title,
        studentIds,
      });
    }

    return updated;
  }
}
