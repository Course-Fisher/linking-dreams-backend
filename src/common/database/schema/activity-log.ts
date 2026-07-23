import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),

    organizationId: text('organization_id').notNull(),

    actorId: text('actor_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    actorName: varchar('actor_name', { length: 255 }),
    actorEmail: varchar('actor_email', { length: 255 }),
    actorRole: varchar('actor_role', { length: 255 }),

    resource: varchar({ length: 64 }).notNull(),
    action: varchar({ length: 32 }).notNull(),

    entityId: varchar('entity_id', { length: 128 }),

    method: varchar({ length: 10 }).notNull(),
    path: text().notNull(),
    statusCode: integer('status_code'),
    ipAddress: varchar('ip_address', { length: 64 }),
    userAgent: text('user_agent'),

    metadata: jsonb().$type<Record<string, unknown>>(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('activity_logs_org_created_idx').on(
      table.organizationId,
      table.createdAt.desc(),
    ),
    index('activity_logs_org_actor_idx').on(
      table.organizationId,
      table.actorId,
    ),
    index('activity_logs_org_resource_idx').on(
      table.organizationId,
      table.resource,
    ),
  ],
);

export type ActivityLog = typeof activityLogs.$inferSelect;
export type NewActivityLog = typeof activityLogs.$inferInsert;
