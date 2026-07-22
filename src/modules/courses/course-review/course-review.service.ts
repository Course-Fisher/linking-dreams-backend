import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

@Injectable()
export class CourseReviewService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getThread(courseId: number) {
    return this.database.query.courseReviewEvents.findMany({
      where: eq(schema.courseReviewEvents.courseId, courseId),
      orderBy: [desc(schema.courseReviewEvents.createdAt)],
      with: {
        author: { columns: { name: true } },
      },
    });
  }

  async submitForReview(courseId: number) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { status: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.status === 'pending') {
      throw new ConflictException('Course has already been submitted');
    }

    await this.database
      .update(schema.courses)
      .set({ status: 'pending' })
      .where(eq(schema.courses.id, courseId));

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

  async getOffer(offerId: number) {
    const offer = await this.database.query.courseReviewEvents.findFirst({
      where: eq(schema.courseReviewEvents.id, offerId),
    });
    if (!offer || offer.percentage === null) {
      throw new NotFoundException('Split offer not found');
    }
    return offer;
  }

  async proposeOrCounter(
    courseId: number,
    authorId: string,
    authorRole: 'admin' | 'instructor',
    percentage: number,
    respondedById?: string,
  ) {
    return this.database.transaction(async (tx) => {
      const [latest] = await tx
        .select()
        .from(schema.courseReviewEvents)
        .where(eq(schema.courseReviewEvents.courseId, courseId))
        .orderBy(desc(schema.courseReviewEvents.createdAt))
        .limit(1);

      if (latest?.status === 'pending') {
        if (latest.authorRole === authorRole) {
          throw new ConflictException('You already have a pending offer');
        }

        await tx
          .update(schema.courseReviewEvents)
          .set({
            status: 'countered',
            respondedById,
            respondedAt: new Date(),
          })
          .where(eq(schema.courseReviewEvents.id, latest.id));
      }

      const [offer] = await tx
        .insert(schema.courseReviewEvents)
        .values({
          courseId,
          authorId,
          authorRole,
          percentage: percentage.toFixed(2),
          status: 'pending',
        })
        .returning();

      return offer;
    });
  }

  async respond(
    offerId: number,
    action: 'accept' | 'reject',
    respondedById: string,
  ) {
    const offer = await this.getOffer(offerId);
    if (offer.status !== 'pending') {
      throw new ConflictException('This offer has already been responded to');
    }

    const isAccepted = action === 'accept';

    return this.database.transaction(async (tx) => {
      const [updated] = await tx
        .update(schema.courseReviewEvents)
        .set({
          status: isAccepted ? 'accepted' : 'rejected',
          respondedById,
          respondedAt: new Date(),
        })
        .where(eq(schema.courseReviewEvents.id, offerId))
        .returning();

      if (isAccepted) {
        await tx
          .update(schema.courses)
          .set({ splitPercentage: offer.percentage, updatedAt: new Date() })
          .where(eq(schema.courses.id, offer.courseId));
      }

      return updated;
    });
  }

  async requestChanges(courseId: number, authorId: string, message: string) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { status: true },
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

  async publish(courseId: number) {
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

    const [updated] = await this.database
      .update(schema.courses)
      .set({ status: 'reviewed', isPublished: true, updatedAt: new Date() })
      .where(eq(schema.courses.id, courseId))
      .returning();

    if (!course.isPublished) {
      const enrollments = await this.database
        .selectDistinct({ studentId: schema.enrollments.studentId })
        .from(schema.enrollments)
        .where(eq(schema.enrollments.courseId, courseId));

      this.eventEmitter.emit('course.published', {
        courseId,
        teacherId: updated.teacherId,
        title: updated.title,
        studentIds: enrollments.map((e) => e.studentId),
      });
    }

    return updated;
  }
}
