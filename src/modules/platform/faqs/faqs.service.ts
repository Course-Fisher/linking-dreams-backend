import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, ilike, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Page } from '@dto/cursor-page.dto';
import { paginate } from '@utils/pagination.util';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CreateFaqDto } from './dto/create-faq.dto';
import { FaqsQueryDto } from './dto/faqs-query.dto';
import { UpdateFaqDto } from './dto/update-faq.dto';

const FAQ_PUBLIC_COLUMNS = {
  id: true,
  question: true,
  answer: true,
  category: true,
} as const;

type PublicFaq = Pick<
  typeof schema.faqs.$inferSelect,
  'id' | 'question' | 'answer' | 'category'
>;

@Injectable()
export class FaqsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async create(createFaqDto: CreateFaqDto) {
    const [faq] = await this.database
      .insert(schema.faqs)
      .values(createFaqDto)
      .returning();
    return faq;
  }

  async findAllForUser(query: FaqsQueryDto): Promise<Page<PublicFaq>> {
    const { limit = 10, page = 1, search, category } = query;
    const offset = (page - 1) * limit;

    const where = and(
      eq(schema.faqs.isPublished, true),
      category ? eq(schema.faqs.category, category) : undefined,
      search
        ? or(
            ilike(schema.faqs.question, `%${search}%`),
            ilike(schema.faqs.answer, `%${search}%`),
          )
        : undefined,
    );

    const items = await this.database.query.faqs.findMany({
      where,
      columns: FAQ_PUBLIC_COLUMNS,
      limit: limit + 1,
      offset,
      orderBy: [asc(schema.faqs.order), asc(schema.faqs.id)],
    });

    return paginate(items, limit, page);
  }

  async findAllForAdmin(
    query: FaqsQueryDto,
  ): Promise<Page<typeof schema.faqs.$inferSelect>> {
    const { limit = 10, page = 1, search, category, isPublished } = query;
    const offset = (page - 1) * limit;

    const where = and(
      isPublished !== undefined
        ? eq(schema.faqs.isPublished, isPublished)
        : undefined,
      category ? eq(schema.faqs.category, category) : undefined,
      search
        ? or(
            ilike(schema.faqs.question, `%${search}%`),
            ilike(schema.faqs.answer, `%${search}%`),
          )
        : undefined,
    );

    const items = await this.database.query.faqs.findMany({
      where,
      limit: limit + 1,
      offset,
      orderBy: [asc(schema.faqs.order), asc(schema.faqs.id)],
    });

    return paginate(items, limit, page);
  }

  async findCategories(includeUnpublished: boolean): Promise<string[]> {
    const rows = await this.database
      .selectDistinct({ category: schema.faqs.category })
      .from(schema.faqs)
      .where(
        and(
          isNotNull(schema.faqs.category),
          includeUnpublished ? undefined : eq(schema.faqs.isPublished, true),
        ),
      )
      .orderBy(asc(schema.faqs.category));

    return rows
      .map((row) => row.category)
      .filter((category): category is string => category !== null);
  }

  async findOne(id: number): Promise<PublicFaq> {
    const faq = await this.database.query.faqs.findFirst({
      where: and(eq(schema.faqs.id, id), eq(schema.faqs.isPublished, true)),
      columns: FAQ_PUBLIC_COLUMNS,
    });
    if (!faq) throw new NotFoundException(`FAQ with ID ${id} not found`);
    return faq;
  }

  async findOneForAdmin(id: number) {
    const faq = await this.database.query.faqs.findFirst({
      where: eq(schema.faqs.id, id),
    });
    if (!faq) throw new NotFoundException(`FAQ with ID ${id} not found`);
    return faq;
  }

  async update(id: number, updateFaqDto: UpdateFaqDto) {
    const [updated] = await this.database
      .update(schema.faqs)
      .set(updateFaqDto)
      .where(eq(schema.faqs.id, id))
      .returning();
    if (!updated) throw new NotFoundException(`FAQ with ID ${id} not found`);
    return updated;
  }

  async reorder(orders: { id: number; order: number }[]) {
    if (orders.length === 0) return { success: true };

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) => sql`WHEN ${schema.faqs.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.faqs)
      .set({ order: caseExpr })
      .where(
        inArray(
          schema.faqs.id,
          orders.map((o) => o.id),
        ),
      );

    return { success: true };
  }

  async remove(id: number) {
    const [deleted] = await this.database
      .delete(schema.faqs)
      .where(eq(schema.faqs.id, id))
      .returning();
    if (!deleted) throw new NotFoundException(`FAQ with ID ${id} not found`);
    return { success: true };
  }
}
