import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CreateCustomerCareContactDto } from './dto/create-customer-care-contact.dto';
import { CustomerCareQueryDto } from './dto/customer-care-query.dto';
import { UpdateCustomerCareContactDto } from './dto/update-customer-care-contact.dto';

const contacts = schema.customerCareContacts;

const PUBLIC_COLUMNS = {
  id: true,
  label: true,
  channel: true,
  value: true,
  description: true,
  availableHours: true,
} as const;

const ORDER_BY = [asc(contacts.order), asc(contacts.id)];

@Injectable()
export class CustomerCareService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  findAllPublic(query: CustomerCareQueryDto) {
    return this.database.query.customerCareContacts.findMany({
      where: and(
        eq(contacts.isActive, true),
        query.channel ? eq(contacts.channel, query.channel) : undefined,
      ),
      columns: PUBLIC_COLUMNS,
      orderBy: ORDER_BY,
    });
  }

  findAllForAdmin(query: CustomerCareQueryDto) {
    return this.database.query.customerCareContacts.findMany({
      where: and(
        query.isActive !== undefined
          ? eq(contacts.isActive, query.isActive)
          : undefined,
        query.channel ? eq(contacts.channel, query.channel) : undefined,
      ),
      orderBy: ORDER_BY,
    });
  }

  async findOne(id: number) {
    const contact = await this.database.query.customerCareContacts.findFirst({
      where: eq(contacts.id, id),
    });
    if (!contact) throw this.notFound(id);
    return contact;
  }

  async create(dto: CreateCustomerCareContactDto) {
    const [created] = await this.database
      .insert(contacts)
      .values({
        ...dto,
        order:
          dto.order ??
          sql<number>`(SELECT COALESCE(MAX(${contacts.order}), 0) + 1 FROM ${contacts})`,
      })
      .returning();
    return created;
  }

  async update(id: number, dto: UpdateCustomerCareContactDto) {
    const [updated] = await this.database
      .update(contacts)
      .set(dto)
      .where(eq(contacts.id, id))
      .returning();
    if (!updated) throw this.notFound(id);
    return updated;
  }

  async reorder(orders: { id: number; order: number }[]) {
    if (orders.length === 0) return { success: true };

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) => sql`WHEN ${contacts.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(contacts)
      .set({ order: caseExpr })
      .where(
        inArray(
          contacts.id,
          orders.map((o) => o.id),
        ),
      );

    return { success: true };
  }

  async remove(id: number) {
    const [deleted] = await this.database
      .delete(contacts)
      .where(eq(contacts.id, id))
      .returning();
    if (!deleted) throw this.notFound(id);
    return { success: true };
  }

  private notFound(id: number) {
    return new NotFoundException(
      `Customer care contact with ID ${id} not found`,
    );
  }
}
