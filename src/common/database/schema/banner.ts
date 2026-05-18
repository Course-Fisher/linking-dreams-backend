import {
  integer,
  pgTable,
  text,
  timestamp,
  boolean,
  varchar,
} from 'drizzle-orm/pg-core';

export const banners = pgTable('banners', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  title: varchar({ length: 255 }).notNull(),
  imageUrl: text('image_url').notNull(),
  linkUrl: text('link_url'),
  category: varchar({ length: 100 }),
  order: integer('order').default(0).notNull(),
  isPublished: boolean('is_published').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
