import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gt, ilike } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { CursorPage } from '../../../common/dto/cursor-page.dto';
import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { BannersQueryDto } from './dto/banners-query.dto';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

@Injectable()
export class BannersService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async create(createBannerDto: CreateBannerDto) {
    const [banner] = await this.database
      .insert(schema.banners)
      .values(createBannerDto)
      .returning();
    return banner;
  }

  async findAllForUser(
    query: BannersQueryDto,
  ): Promise<CursorPage<typeof schema.banners.$inferSelect>> {
    const { limit = 10, cursor, search, category } = query;

    const where = and(
      eq(schema.banners.isPublished, true),
      cursor ? gt(schema.banners.id, cursor) : undefined,
      category ? eq(schema.banners.category, category) : undefined,
      search ? ilike(schema.banners.title, `%${search}%`) : undefined,
    );

    return this.paginate(where, limit);
  }

  async findAllForAdmin(
    query: BannersQueryDto,
  ): Promise<CursorPage<typeof schema.banners.$inferSelect>> {
    const { limit = 10, cursor, search, category, isPublished } = query;

    const where = and(
      isPublished !== undefined
        ? eq(schema.banners.isPublished, isPublished)
        : undefined,
      cursor ? gt(schema.banners.id, cursor) : undefined,
      category ? eq(schema.banners.category, category) : undefined,
      search ? ilike(schema.banners.title, `%${search}%`) : undefined,
    );

    return this.paginate(where, limit);
  }

  private async paginate(
    where: ReturnType<typeof and>,
    limit: number,
  ): Promise<CursorPage<typeof schema.banners.$inferSelect>> {
    const items = await this.database.query.banners.findMany({
      where,
      limit: limit + 1,
      orderBy: [desc(schema.banners.order), schema.banners.id],
    });

    const hasMore = items.length > limit;
    const data = hasMore ? items.slice(0, -1) : items;
    const nextCursor: string | null =
      hasMore && data.length > 0 ? String(data[data.length - 1].id) : null;

    return { data, nextCursor, hasMore };
  }

  async findOneForStudent(id: number) {
    const banner = await this.database.query.banners.findFirst({
      where: and(
        eq(schema.banners.id, id),
        eq(schema.banners.isPublished, true),
      ),
    });

    if (!banner) {
      throw new NotFoundException(`Banner with ID ${id} not found`);
    }

    return banner;
  }

  async findOneForInstructor(id: number) {
    return this.findOneForAdmin(id);
  }

  async findOneForAdmin(id: number) {
    const banner = await this.database.query.banners.findFirst({
      where: eq(schema.banners.id, id),
    });

    if (!banner) {
      throw new NotFoundException(`Banner with ID ${id} not found`);
    }

    return banner;
  }

  async update(id: number, updateBannerDto: UpdateBannerDto) {
    const [updated] = await this.database
      .update(schema.banners)
      .set(updateBannerDto)
      .where(eq(schema.banners.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundException(`Banner with ID ${id} not found`);
    }

    return updated;
  }

  async remove(id: number) {
    const [deleted] = await this.database
      .delete(schema.banners)
      .where(eq(schema.banners.id, id))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Banner with ID ${id} not found`);
    }

    return { success: true };
  }
}
