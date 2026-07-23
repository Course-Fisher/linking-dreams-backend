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
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
