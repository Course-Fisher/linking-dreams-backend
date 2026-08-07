import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  ne,
  or,
  type SQL,
} from 'drizzle-orm';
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
  securityOnly?: boolean;
  sortBy?: 'createdAt' | 'action' | 'resource';
  sortOrder?: 'asc' | 'desc';
}

export interface ActivityViewer {
  id: string;
  scopeCondition?: SQL;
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

  async roleAtTheTime(
    organizationId: string,
    userId: string | undefined,
  ): Promise<string | undefined> {
    if (!userId) return undefined;
    const member = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.organizationId, organizationId),
        eq(schema.member.userId, userId),
      ),
      columns: { role: true },
    });
    return member?.role ?? undefined;
  }

  async list(
    organizationId: string,
    viewer: ActivityViewer,
    query: ActivityQuery = {},
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const filters: SQL[] = [eq(activityLogs.organizationId, organizationId)];

    if (query.actorId) filters.push(eq(activityLogs.actorId, query.actorId));
    if (query.resource) filters.push(eq(activityLogs.resource, query.resource));
    if (query.action) filters.push(eq(activityLogs.action, query.action));
    if (query.securityOnly)
      filters.push(eq(activityLogs.isSecurityEvent, true));
    if (query.excludeSelf) {
      filters.push(
        or(isNull(activityLogs.actorId), ne(activityLogs.actorId, viewer.id))!,
      );
    }
    if (query.from)
      filters.push(gte(activityLogs.createdAt, new Date(query.from)));
    if (query.to) filters.push(lte(activityLogs.createdAt, new Date(query.to)));

    if (viewer.scopeCondition) {
      filters.push(
        or(
          inArray(
            activityLogs.courseId,
            this.database
              .select({ id: schema.courses.id })
              .from(schema.courses)
              .where(viewer.scopeCondition),
          ),
          eq(activityLogs.actorId, viewer.id),
          eq(activityLogs.isSecurityEvent, true),
        )!,
      );
    }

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
    const org = eq(activityLogs.organizationId, organizationId);

    const [actors, resources, actions] = await Promise.all([
      this.database
        .select({
          actorId: activityLogs.actorId,
          actorName: max(activityLogs.actorName),
          actorEmail: max(activityLogs.actorEmail),
        })
        .from(activityLogs)
        .where(and(org, isNotNull(activityLogs.actorId)))
        .groupBy(activityLogs.actorId),
      this.database
        .selectDistinct({ resource: activityLogs.resource })
        .from(activityLogs)
        .where(org),
      this.database
        .selectDistinct({ action: activityLogs.action })
        .from(activityLogs)
        .where(org),
    ]);

    return {
      actors,
      resources: resources.map((row) => row.resource).sort(),
      actions: actions.map((row) => row.action).sort(),
    };
  }

  assertOrganization(organizationId?: string): string {
    if (!organizationId) {
      throw new ForbiddenException('No active organization');
    }
    return organizationId;
  }
}
