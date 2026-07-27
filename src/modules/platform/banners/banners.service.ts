import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, ilike } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Page } from '@dto/cursor-page.dto';
import { paginate } from '@utils/pagination.util';
import { CloudinaryService } from '@cloudinary/cloudinary.service';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { BannersQueryDto } from './dto/banners-query.dto';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

const BANNER_PUBLIC_COLUMNS = {
  id: true,
  title: true,
  imageUrl: true,
  linkUrl: true,
  category: true,
} as const;

type PublicBanner = Pick<
  typeof schema.banners.$inferSelect,
  'id' | 'title' | 'imageUrl' | 'linkUrl' | 'category'
>;

@Injectable()
export class BannersService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async create(createBannerDto: CreateBannerDto, image?: Express.Multer.File) {
    const imageUrl = image
      ? (await this.cloudinary.upload(image, 'banners')).secureUrl
      : createBannerDto.imageUrl;

    if (!imageUrl) {
      throw new BadRequestException('A banner image is required');
    }

    const [banner] = await this.database
      .insert(schema.banners)
      .values({ ...createBannerDto, imageUrl })
      .returning();
    return banner;
  }

  async findAllForUser(query: BannersQueryDto): Promise<Page<PublicBanner>> {
    const { limit = 10, page = 1, search, category } = query;

    const offset = (page - 1) * limit;

    const where = and(
      eq(schema.banners.isPublished, true),
      category ? eq(schema.banners.category, category) : undefined,
      search ? ilike(schema.banners.title, `%${search}%`) : undefined,
    );

    const items = await this.database.query.banners.findMany({
      where,
      columns: BANNER_PUBLIC_COLUMNS,
      limit: limit + 1,
      offset,
      orderBy: [desc(schema.banners.order), schema.banners.id],
    });

    return paginate(items, limit, page);
  }

  async findAllForAdmin(
    query: BannersQueryDto,
  ): Promise<Page<typeof schema.banners.$inferSelect>> {
    const { limit = 10, page = 1, search, category, isPublished } = query;

    const offset = (page - 1) * limit;

    const where = and(
      isPublished !== undefined
        ? eq(schema.banners.isPublished, isPublished)
        : undefined,
      category ? eq(schema.banners.category, category) : undefined,
      search ? ilike(schema.banners.title, `%${search}%`) : undefined,
    );

    const items = await this.database.query.banners.findMany({
      where,
      limit: limit + 1,
      offset,
      orderBy: [desc(schema.banners.order), schema.banners.id],
    });

    return paginate(items, limit, page);
  }

  async findOne(id: number): Promise<PublicBanner> {
    const banner = await this.database.query.banners.findFirst({
      where: and(
        eq(schema.banners.id, id),
        eq(schema.banners.isPublished, true),
      ),
      columns: BANNER_PUBLIC_COLUMNS,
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

  async update(
    id: number,
    updateBannerDto: UpdateBannerDto,
    image?: Express.Multer.File,
  ) {
    const values = image
      ? {
          ...updateBannerDto,
          imageUrl: (await this.cloudinary.upload(image, 'banners')).secureUrl,
        }
      : updateBannerDto;

    const [updated] = await this.database
      .update(schema.banners)
      .set(values)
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
