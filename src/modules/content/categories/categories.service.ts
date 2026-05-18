import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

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

  async findAll() {
    return this.database
      .select()
      .from(schema.categories)
      .orderBy(desc(schema.categories.createdAt));
  }

  async findOne(id: number) {
    const [category] = await this.database
      .select()
      .from(schema.categories)
      .where(eq(schema.categories.id, id))
      .limit(1);

    if (!category) {
      throw new NotFoundException();
    }
    return category;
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
