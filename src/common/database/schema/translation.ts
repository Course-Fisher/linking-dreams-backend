import {
  index,
  pgTable,
  text,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/pg-core';
import { integer } from 'drizzle-orm/pg-core';

export const translations = pgTable(
  'translations',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    locale: varchar({ length: 16 }).notNull(),
    key: varchar({ length: 128 }).notNull(),
    value: text().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_translations_locale').on(t.locale),
    unique('uq_translations_locale_key').on(t.locale, t.key),
  ],
);

export type Translation = typeof translations.$inferSelect;
