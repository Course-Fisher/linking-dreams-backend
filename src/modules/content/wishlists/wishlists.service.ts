import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { cursorPage } from '../../../common/utils/pagination.util';
import { CursorPage } from '../../../common/dto/cursor-page.dto';
import { AuthorizationService } from '../common/authorization.service';

interface WishlistsQueryParams {
  studentId?: string;
  courseId?: number;
  cursor?: string;
  limit?: number;
}

@Injectable()
export class WishlistsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async findAllForUser(
    session: UserSession,
    params: WishlistsQueryParams,
  ): Promise<CursorPage<typeof schema.wishlists.$inferSelect>> {
    const { cursor, limit = 10 } = params;
    const conditions: (SQL | undefined)[] = [
      eq(schema.wishlists.userId, session.user.id),
    ];
    if (cursor) conditions.push(sql`${schema.wishlists.createdAt} < ${cursor}`);

    const rows = await this.database
      .select()
      .from(schema.wishlists)
      .where(and(...conditions))
      .orderBy(desc(schema.wishlists.createdAt))
      .limit(limit + 1);

    return cursorPage(rows, limit, 'createdAt');
  }

  async findAllForAdmin(
    params: WishlistsQueryParams,
  ): Promise<CursorPage<typeof schema.wishlists.$inferSelect>> {
    const { studentId, courseId, cursor, limit = 10 } = params;
    const conditions: (SQL | undefined)[] = [];
    if (studentId) conditions.push(eq(schema.wishlists.userId, studentId));
    if (courseId) conditions.push(eq(schema.wishlists.courseId, courseId));
    if (cursor) conditions.push(sql`${schema.wishlists.createdAt} < ${cursor}`);

    const whereCondition =
      conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.database
      .select()
      .from(schema.wishlists)
      .where(whereCondition)
      .orderBy(desc(schema.wishlists.createdAt))
      .limit(limit + 1);

    return cursorPage(rows, limit, 'createdAt');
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

  async remove(courseId: number, id: number, session: UserSession) {
    const [wishlist] = await this.database
      .select()
      .from(schema.wishlists)
      .where(
        and(
          eq(schema.wishlists.id, id),
          eq(schema.wishlists.courseId, courseId),
        ),
      )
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
