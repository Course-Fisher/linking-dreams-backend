import {
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  boolean,
  varchar,
} from 'drizzle-orm/pg-core';
import { courses } from './courses';

export const advertisements = pgTable('advertisements', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  title: varchar({ length: 255 }).notNull(),
  type: varchar({ length: 50 }).notNull(),
  placement: varchar({ length: 50 }).notNull(),
  screen: varchar({ length: 100 }),
  courseId: integer('course_id').references(() => courses.id, {
    onDelete: 'cascade',
  }),
  imageUrl: text('image_url'),
  linkUrl: text('link_url'),
  metadata: jsonb().$type<Record<string, unknown>>(),
  order: integer('order').default(0).notNull(),
  isPublished: boolean('is_published').default(false).notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  frequency: varchar({ length: 20 }).default('every_open').notNull(),
  closeDelaySeconds: integer('close_delay_seconds').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
