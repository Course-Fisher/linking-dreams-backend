import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Page } from '@dto/cursor-page.dto';
import { paginate } from '@utils/pagination.util';
import { StorageService } from '@storage/storage.service';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AdvertisementsQueryDto } from './dto/advertisements-query.dto';
import { CreateAdvertisementDto } from './dto/create-advertisement.dto';
import { UpdateAdvertisementDto } from './dto/update-advertisement.dto';

const ADVERTISEMENT_PUBLIC_COLUMNS = {
  id: true,
  title: true,
  type: true,
  placement: true,
  screen: true,
  courseId: true,
  imageUrl: true,
  linkUrl: true,
  metadata: true,
  startsAt: true,
  endsAt: true,
  frequency: true,
  closeDelaySeconds: true,
} as const;

type PublicAdvertisement = Pick<
  typeof schema.advertisements.$inferSelect,
  keyof typeof ADVERTISEMENT_PUBLIC_COLUMNS
>;

function runningNow() {
  const { startsAt, endsAt } = schema.advertisements;
  return sql`(${startsAt} IS NULL OR ${startsAt} <= now()) AND (${endsAt} IS NULL OR ${endsAt} > now())`;
}

@Injectable()
export class AdvertisementsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly storage: StorageService,
  ) {}

  async create(
    createAdvertisementDto: CreateAdvertisementDto,
    image?: Express.Multer.File,
  ) {
    const imageUrl = image
      ? (await this.storage.uploadPublic(image, 'advertisements')).url
      : createAdvertisementDto.imageUrl;

    const [advertisement] = await this.database
      .insert(schema.advertisements)
      .values({ ...createAdvertisementDto, imageUrl })
      .returning();
    return advertisement;
  }

  async findAllForUser(
    query: AdvertisementsQueryDto,
  ): Promise<Page<PublicAdvertisement>> {
    const {
      limit = 10,
      page = 1,
      search,
      type,
      placement,
      screen,
      courseId,
    } = query;

    const offset = (page - 1) * limit;

    const where = and(
      eq(schema.advertisements.isPublished, true),
      runningNow(),
      type ? eq(schema.advertisements.type, type) : undefined,
      placement ? eq(schema.advertisements.placement, placement) : undefined,
      screen
        ? or(
            eq(schema.advertisements.screen, screen),
            isNull(schema.advertisements.screen),
          )
        : undefined,
      courseId ? eq(schema.advertisements.courseId, courseId) : undefined,
      search ? ilike(schema.advertisements.title, `%${search}%`) : undefined,
    );

    const items = await this.database.query.advertisements.findMany({
      where,
      columns: ADVERTISEMENT_PUBLIC_COLUMNS,
      limit: limit + 1,
      offset,
      orderBy: [desc(schema.advertisements.order), schema.advertisements.id],
    });

    return paginate(items, limit, page);
  }

  async findAllForAdmin(
    query: AdvertisementsQueryDto,
  ): Promise<Page<typeof schema.advertisements.$inferSelect>> {
    const {
      limit = 10,
      page = 1,
      search,
      type,
      placement,
      screen,
      courseId,
      isPublished,
    } = query;

    const offset = (page - 1) * limit;

    const where = and(
      isPublished !== undefined
        ? eq(schema.advertisements.isPublished, isPublished)
        : undefined,
      type ? eq(schema.advertisements.type, type) : undefined,
      placement ? eq(schema.advertisements.placement, placement) : undefined,
      screen ? eq(schema.advertisements.screen, screen) : undefined,
      courseId ? eq(schema.advertisements.courseId, courseId) : undefined,
      search ? ilike(schema.advertisements.title, `%${search}%`) : undefined,
    );

    const items = await this.database.query.advertisements.findMany({
      where,
      limit: limit + 1,
      offset,
      orderBy: [desc(schema.advertisements.order), schema.advertisements.id],
    });

    return paginate(items, limit, page);
  }

  async findOne(id: number): Promise<PublicAdvertisement> {
    const advertisement = await this.database.query.advertisements.findFirst({
      where: and(
        eq(schema.advertisements.id, id),
        eq(schema.advertisements.isPublished, true),
      ),
      columns: ADVERTISEMENT_PUBLIC_COLUMNS,
    });

    if (!advertisement) {
      throw new NotFoundException(`Advertisement with ID ${id} not found`);
    }

    return advertisement;
  }

  async findOneForAdmin(id: number) {
    const advertisement = await this.database.query.advertisements.findFirst({
      where: eq(schema.advertisements.id, id),
    });

    if (!advertisement) {
      throw new NotFoundException(`Advertisement with ID ${id} not found`);
    }

    return advertisement;
  }

  async update(
    id: number,
    updateAdvertisementDto: UpdateAdvertisementDto,
    image?: Express.Multer.File,
  ) {
    const values = image
      ? {
          ...updateAdvertisementDto,
          imageUrl: (await this.storage.uploadPublic(image, 'advertisements'))
            .url,
        }
      : updateAdvertisementDto;

    const [updated] = await this.database
      .update(schema.advertisements)
      .set(values)
      .where(eq(schema.advertisements.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundException(`Advertisement with ID ${id} not found`);
    }

    return updated;
  }

  async remove(id: number) {
    const [deleted] = await this.database
      .delete(schema.advertisements)
      .where(eq(schema.advertisements.id, id))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Advertisement with ID ${id} not found`);
    }

    return { success: true };
  }
}
