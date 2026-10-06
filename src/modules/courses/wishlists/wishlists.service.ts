import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { publicPriceFields } from '../course-showcase';
import { Page } from '@dto/cursor-page.dto';
import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import {
  PUBLIC_COURSE_CARD_COLUMNS,
  PUBLIC_COURSE_CARD_RELATIONS,
} from '@modules/courses/courses.service';

interface WishlistsQueryParams {
  studentId?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class WishlistsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  async findAllForUser(session: UserSession, params: WishlistsQueryParams) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.wishlists.userId, session.user.id),
    ];

    const rows = await this.database.query.wishlists.findMany({
      columns: { id: true, userId: true, courseId: true, createdAt: true },
      with: {
        course: {
          columns: PUBLIC_COURSE_CARD_COLUMNS,
          with: PUBLIC_COURSE_CARD_RELATIONS,
        },
      },
      where: and(...conditions),
      orderBy: desc(schema.wishlists.createdAt),
      limit: limit + 1,
      offset,
    });

    const courseIds = rows.map((r) => r.course?.id).filter((id) => id != null);
    const ratings = courseIds.length
      ? await this.database
          .select({
            courseId: schema.reviews.courseId,
            avgRating: sql<string>`AVG(${schema.reviews.rating})`.as(
              'avg_rating',
            ),
          })
          .from(schema.reviews)
          .where(inArray(schema.reviews.courseId, courseIds))
          .groupBy(schema.reviews.courseId)
      : [];
    const ratingMap = new Map(ratings.map((r) => [r.courseId, r.avgRating]));

    const data = rows.map((row) => ({
      ...row,
      course: row.course && {
        ...row.course,
        ...publicPriceFields(row.course),
        avgRating: ratingMap.has(row.course.id)
          ? Number(ratingMap.get(row.course.id))
          : null,
      },
    }));

    return paginate(data, limit, page);
  }

  async findAllForAdmin(
    params: WishlistsQueryParams,
  ): Promise<Page<typeof schema.wishlists.$inferSelect>> {
    const { studentId, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [];
    if (studentId) conditions.push(eq(schema.wishlists.userId, studentId));

    const whereCondition =
      conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.database
      .select()
      .from(schema.wishlists)
      .where(whereCondition)
      .orderBy(desc(schema.wishlists.createdAt))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findByCourseForAdmin(
    courseId: number,
    params: { page?: number; limit?: number },
  ) {
    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.wishlists.findMany({
      columns: {
        id: true,
        userId: true,
        courseId: true,
        createdAt: true,
      },
      with: {
        user: { columns: { id: true, name: true, email: true } },
      },
      where: eq(schema.wishlists.courseId, courseId),
      orderBy: desc(schema.wishlists.createdAt),
      limit: limit + 1,
      offset,
    });

    const data = rows.map((row) => ({
      id: row.id,
      studentId: row.userId,
      courseId: row.courseId,
      student: row.user,
      createdAt: row.createdAt,
    }));

    return paginate(data, limit, page);
  }

  async findByCourseForInstructor(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;
    const instructorId = this.instructorContext.resolveInstructorId(session);

    const rows = await this.database
      .select({
        id: schema.wishlists.id,
        userId: schema.wishlists.userId,
        courseId: schema.wishlists.courseId,
        createdAt: schema.wishlists.createdAt,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
      })
      .from(schema.wishlists)
      .innerJoin(schema.user, eq(schema.wishlists.userId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.wishlists.courseId, schema.courses.id),
      )
      .where(
        and(
          eq(schema.wishlists.courseId, courseId),
          eq(schema.courses.teacherId, instructorId),
        ),
      )
      .orderBy(desc(schema.wishlists.createdAt))
      .limit(limit + 1)
      .offset(offset);

    const data = rows.map((row) => ({
      id: row.id,
      studentId: row.userId,
      courseId: row.courseId,
      student: row.student,
      createdAt: row.createdAt,
    }));

    return paginate(data, limit, page);
  }

  async create(courseId: number, session: UserSession) {
    const existing = await this.database.query.wishlists.findFirst({
      where: and(
        eq(schema.wishlists.userId, session.user.id),
        eq(schema.wishlists.courseId, courseId),
      ),
    });
    if (existing) {
      throw new ConflictException('Course already in wishlist');
    }

    const [newWishlist] = await this.database
      .insert(schema.wishlists)
      .values({
        userId: session.user.id,
        courseId: courseId,
      })
      .returning();

    return newWishlist;
  }

  async remove(id: number, session: UserSession) {
    const [wishlist] = await this.database
      .select()
      .from(schema.wishlists)
      .where(eq(schema.wishlists.id, id))
      .limit(1);
    if (!wishlist) {
      throw new NotFoundException();
    }

    if (
      !this.authorizationService.isAdmin(session) &&
      wishlist.userId !== session.user.id
    ) {
      throw new NotFoundException();
    }

    await this.database
      .delete(schema.wishlists)
      .where(eq(schema.wishlists.id, id))
      .returning();

    return { success: true };
  }
}
