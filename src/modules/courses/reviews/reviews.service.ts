import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { AuthorizationService } from '../../../common/shared/authorization.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { StudentCourseAccessService } from '../../../common/shared/student-course-access.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';

interface ReviewsQueryParams {
  studentId?: string;
  rating?: number;
  isPublished?: boolean;
  page?: number;
  limit?: number;
}

const REVIEW_PUBLIC_COLUMNS = {
  id: true,
  rating: true,
  comment: true,
  createdAt: true,
  updatedAt: true,
} as const;

const REVIEW_STAFF_COLUMNS = {
  id: true,
  rating: true,
  comment: true,
  createdAt: true,
  updatedAt: true,
  isPublished: true,
  studentId: true,
} as const;

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  async create(
    courseId: number,
    createReviewDto: CreateReviewDto,
    session: UserSession,
  ) {
    const isEnrolled = await this.validateCourseAccess(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) {
      throw new ForbiddenException(
        'Student must be enrolled to review this course',
      );
    }

    const [existingReview] = await this.database
      .select()
      .from(schema.reviews)
      .where(
        and(
          eq(schema.reviews.studentId, session.user.id),
          eq(schema.reviews.courseId, courseId),
        ),
      )
      .limit(1);

    if (existingReview) {
      throw new BadRequestException('You have already reviewed this course');
    }

    const [newReview] = await this.database
      .insert(schema.reviews)
      .values({
        studentId: session.user.id,
        courseId,
        rating: createReviewDto.rating,
        comment: createReviewDto.comment,
      })
      .returning();

    try {
      const course = await this.database.query.courses.findFirst({
        where: eq(schema.courses.id, courseId),
        columns: { teacherId: true, title: true },
      });

      if (newReview && course) {
        this.eventEmitter.emit('review.created', {
          reviewId: newReview.id,
          courseId,
          studentName: session.user.name,
          rating: newReview.rating,
          teacherId: course.teacherId,
          courseTitle: course.title,
        });
      }
    } catch (error) {
      this.logger.error(
        `Failed to emit review.created for review ${newReview?.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    return newReview;
  }

  async findAllByCourse(
    courseId: number,
    params: Pick<ReviewsQueryParams, 'rating' | 'page' | 'limit'>,
  ) {
    const { rating, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.reviews.courseId, courseId),
      eq(schema.reviews.isPublished, true),
    ];
    if (rating) conditions.push(eq(schema.reviews.rating, rating));

    const reviews = await this.database.query.reviews.findMany({
      columns: REVIEW_PUBLIC_COLUMNS,
      with: {
        student: { columns: { id: true, name: true } },
      },
      where: and(...conditions),
      orderBy: desc(schema.reviews.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(reviews, limit, page);
  }

  async findAllByCourseForStaff(courseId: number, params: ReviewsQueryParams) {
    const { studentId, rating, isPublished, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.reviews.courseId, courseId),
    ];
    if (studentId) conditions.push(eq(schema.reviews.studentId, studentId));
    if (rating) conditions.push(eq(schema.reviews.rating, rating));
    if (isPublished !== undefined)
      conditions.push(eq(schema.reviews.isPublished, isPublished));

    const reviews = await this.database.query.reviews.findMany({
      columns: REVIEW_STAFF_COLUMNS,
      with: {
        student: { columns: { id: true, name: true, email: true } },
      },
      where: and(...conditions),
      orderBy: desc(schema.reviews.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(reviews, limit, page);
  }

  async findOne(id: number) {
    const review = await this.database.query.reviews.findFirst({
      columns: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
        courseId: true,
      },
      where: eq(schema.reviews.id, id),
    });

    if (!review) {
      throw new NotFoundException();
    }

    return review;
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const review = await this.database.query.reviews.findFirst({
      columns: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
        courseId: true,
        isPublished: true,
        studentId: true,
      },
      with: { student: { columns: { id: true, name: true, email: true } } },
      where: eq(schema.reviews.id, id),
    });

    if (!review) {
      throw new NotFoundException();
    }

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, review.courseId),
      columns: { teacherId: true },
    });
    const instructorId =
      await this.instructorContext.tryResolveInstructorId(session);
    if (!course || instructorId === null || course.teacherId !== instructorId) {
      throw new NotFoundException();
    }

    return review;
  }

  async findOneForAdmin(id: number) {
    const review = await this.database.query.reviews.findFirst({
      columns: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
        courseId: true,
        isPublished: true,
        studentId: true,
      },
      with: { student: { columns: { id: true, name: true, email: true } } },
      where: eq(schema.reviews.id, id),
    });

    if (!review) {
      throw new NotFoundException();
    }

    return review;
  }

  async update(
    id: number,
    updateReviewDto: UpdateReviewDto,
    session: UserSession,
  ) {
    await this.validateReviewOwnership(id, session);

    const [updatedReview] = await this.database
      .update(schema.reviews)
      .set({
        rating: updateReviewDto.rating,
        comment: updateReviewDto.comment,
        isPublished: updateReviewDto.isPublished,
      })
      .where(eq(schema.reviews.id, id))
      .returning();

    if (!updatedReview) {
      throw new NotFoundException();
    }

    return { message: 'Review Published' };
  }

  async remove(id: number, session: UserSession) {
    await this.validateReviewOwnership(id, session);

    const [deleted] = await this.database
      .delete(schema.reviews)
      .where(eq(schema.reviews.id, id))
      .returning();

    if (!deleted) {
      throw new NotFoundException();
    }

    return { message: 'Review Removed' };
  }

  private async validateCourseAccess(
    courseId: number,
    studentId: string,
  ): Promise<boolean> {
    return this.studentAccess.hasFullCourseAccess(courseId, studentId);
  }

  private async validateReviewOwnership(
    reviewId: number,
    session: UserSession,
  ) {
    const review = await this.database
      .select()
      .from(schema.reviews)
      .where(eq(schema.reviews.id, reviewId))
      .limit(1);

    if (!review.length) {
      throw new NotFoundException();
    }

    const isOwner = review[0].studentId === session.user.id;
    const isAdminOrInstructor =
      this.authorizationService.isAdmin(session) ||
      (await this.instructorContext.tryResolveInstructorId(session)) !== null;

    if (!isOwner && !isAdminOrInstructor) {
      throw new ForbiddenException('You can only modify your own reviews');
    }
  }
}
