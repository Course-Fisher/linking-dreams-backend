import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { type SQL, and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CoursesService } from '../courses.service';
import type { CourseType } from '../dto/create-course.dto';
import { CategoriesQueryDto } from './dto/categories-query.dto';
import { MemberScopeService } from '@shared/member-scope.service';

type ScopedCategoryIds = ReturnType<MemberScopeService['categoryIdsWhere']>;

interface AdminCategoriesQueryParams extends CategoriesQueryDto {
  scopedCategoryIds?: ScopedCategoryIds;
}
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

interface CategoryCoursesQueryParams {
  search?: string;
  page?: number;
  limit?: number;
  isFeatured?: boolean;
  level?: 'beginner' | 'intermediate' | 'advanced';
  type?: CourseType;
  sortBy?: 'newest' | 'popular' | 'trending';
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
}

@Injectable()
export class CategoriesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly coursesService: CoursesService,
  ) {}

  private readonly categoryColumns = {
    id: schema.categories.id,
    slug: schema.categories.slug,
    title: schema.categories.title,
    description: schema.categories.description,
    thumbnail: schema.categories.thumbnail,
    createdAt: schema.categories.createdAt,
    updatedAt: schema.categories.updatedAt,
  } as const;

  private resolveIdOrSlug(idOrSlug: string | number) {
    const numericId = Number(idOrSlug);
    return Number.isInteger(numericId)
      ? eq(schema.categories.id, numericId)
      : eq(schema.categories.slug, String(idOrSlug));
  }

  async findAll() {
    const publishedCounts = this.database
      .select({
        categoryId: schema.courses.categoryId,
        count: sql<number>`COUNT(*)`.as('published_count'),
      })
      .from(schema.courses)
      .where(eq(schema.courses.isPublished, true))
      .groupBy(schema.courses.categoryId)
      .as('published_counts');

    const rows = await this.database
      .select({
        ...this.categoryColumns,
        publishedCoursesCount: sql<number>`COALESCE(${publishedCounts.count}, 0)::int`,
      })
      .from(schema.categories)
      .leftJoin(
        publishedCounts,
        eq(schema.categories.id, publishedCounts.categoryId),
      )
      .orderBy(asc(schema.categories.title));

    return rows;
  }

  async findAllForAdmin(params: AdminCategoriesQueryParams) {
    const { search, sortBy, sortOrder, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const where = and(
      search
        ? sql`${schema.categories.title} ILIKE ${'%' + search + '%'}`
        : undefined,
      params.scopedCategoryIds
        ? inArray(schema.categories.id, params.scopedCategoryIds)
        : undefined,
    );

    const column =
      sortBy === 'createdAt'
        ? schema.categories.createdAt
        : schema.categories.title;
    const orderBy: SQL = sortOrder === 'desc' ? desc(column) : asc(column);

    const publishedCounts = this.database
      .select({
        categoryId: schema.courses.categoryId,
        count: sql<number>`COUNT(*)`.as('published_count'),
      })
      .from(schema.courses)
      .where(eq(schema.courses.isPublished, true))
      .groupBy(schema.courses.categoryId)
      .as('published_counts');

    const rows = await this.database
      .select({
        ...this.categoryColumns,
        publishedCoursesCount: sql<number>`COALESCE(${publishedCounts.count}, 0)::int`,
      })
      .from(schema.categories)
      .leftJoin(
        publishedCounts,
        eq(schema.categories.id, publishedCounts.categoryId),
      )
      .where(where)
      .orderBy(orderBy)
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findCourses(
    idOrSlug: string | number,
    params: CategoryCoursesQueryParams = {},
  ) {
    const [category] = await this.database
      .select(this.categoryColumns)
      .from(schema.categories)
      .where(this.resolveIdOrSlug(idOrSlug))
      .limit(1);

    if (!category) {
      throw new NotFoundException();
    }

    const [{ publishedCoursesCount }] = await this.database
      .select({ publishedCoursesCount: count(schema.courses.id) })
      .from(schema.courses)
      .where(
        and(
          eq(schema.courses.categoryId, category.id),
          eq(schema.courses.isPublished, true),
        ),
      );

    const courses = await this.coursesService.findAll({
      ...params,
      categoryId: category.id,
    });

    return {
      category: { ...category, publishedCoursesCount },
      courses,
    };
  }

  async create(createCategoryDto: CreateCategoryDto) {
    const slug = slugify(createCategoryDto.title, { lower: true });

    const [newCategory] = await this.database
      .insert(schema.categories)
      .values({
        ...createCategoryDto,
        slug,
      })
      .returning();

    return newCategory;
  }

  async findOne(idOrSlug: string | number) {
    const [category] = await this.database
      .select(this.categoryColumns)
      .from(schema.categories)
      .where(this.resolveIdOrSlug(idOrSlug))
      .limit(1);

    if (!category) {
      throw new NotFoundException();
    }

    const [{ publishedCoursesCount }] = await this.database
      .select({ publishedCoursesCount: count(schema.courses.id) })
      .from(schema.courses)
      .where(
        and(
          eq(schema.courses.categoryId, category.id),
          eq(schema.courses.isPublished, true),
        ),
      );

    return { ...category, publishedCoursesCount };
  }

  async update(id: number, updateCategoryDto: UpdateCategoryDto) {
    const { title, ...rest } = updateCategoryDto;

    const payload: Partial<typeof schema.categories.$inferInsert> = {
      ...rest,
      ...(title && { title, slug: slugify(title, { lower: true }) }),
    };

    const [updatedCategory] = await this.database
      .update(schema.categories)
      .set(payload)
      .where(eq(schema.categories.id, id))
      .returning();

    if (!updatedCategory) {
      throw new NotFoundException();
    }

    return updatedCategory;
  }

  async remove(id: number) {
    const [deletedCategory] = await this.database
      .delete(schema.categories)
      .where(eq(schema.categories.id, id))
      .returning();

    if (!deletedCategory) {
      throw new NotFoundException();
    }

    return { success: true };
  }
}
