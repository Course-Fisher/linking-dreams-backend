import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, lte, ne, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { activityLogs, schema } from '@db/schema';
import type { NewActivityLog } from '@db/schema';

export interface ActivityQuery {
  page?: number;
  limit?: number;
  actorId?: string;
  resource?: string;
  action?: string;
  from?: string;
  to?: string;
  excludeSelf?: boolean;
  sortBy?: 'createdAt' | 'action' | 'resource';
  sortOrder?: 'asc' | 'desc';
}

@Injectable()
export class ActivityService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async record(entry: Omit<NewActivityLog, 'id' | 'createdAt'>): Promise<void> {
    await this.database.insert(activityLogs).values(entry);
  }

  async list(
    organizationId: string,
    viewerId: string,
    query: ActivityQuery = {},
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const filters: SQL[] = [eq(activityLogs.organizationId, organizationId)];

    if (query.actorId) filters.push(eq(activityLogs.actorId, query.actorId));
    if (query.resource) filters.push(eq(activityLogs.resource, query.resource));
    if (query.action) filters.push(eq(activityLogs.action, query.action));
    if (query.excludeSelf) filters.push(ne(activityLogs.actorId, viewerId));
    if (query.from)
      filters.push(gte(activityLogs.createdAt, new Date(query.from)));
    if (query.to) filters.push(lte(activityLogs.createdAt, new Date(query.to)));

    const where = and(...filters);

    const sortColumn =
      query.sortBy === 'action'
        ? activityLogs.action
        : query.sortBy === 'resource'
          ? activityLogs.resource
          : activityLogs.createdAt;
    const orderBy =
      query.sortOrder === 'asc' ? asc(sortColumn) : desc(sortColumn);

    const [rows, [total]] = await Promise.all([
      this.database
        .select()
        .from(activityLogs)
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.select({ value: count() }).from(activityLogs).where(where),
    ]);

    return {
      data: rows,
      page,
      limit,
      total: total?.value ?? 0,
      hasMore: page * limit < (total?.value ?? 0),
    };
  }

  async filterOptions(organizationId: string) {
    const rows = await this.database
      .selectDistinct({
        actorId: activityLogs.actorId,
        actorName: activityLogs.actorName,
        actorEmail: activityLogs.actorEmail,
      })
      .from(activityLogs)
      .where(eq(activityLogs.organizationId, organizationId));

    const resources = await this.database
      .selectDistinct({ resource: activityLogs.resource })
      .from(activityLogs)
      .where(eq(activityLogs.organizationId, organizationId));

    return {
      actors: rows.filter((row) => row.actorId),
      resources: resources.map((row) => row.resource).sort(),
    };
  }

  assertOrganization(organizationId?: string): string {
    if (!organizationId) {
      throw new ForbiddenException('No active organization');
    }
    return organizationId;
  }
}
