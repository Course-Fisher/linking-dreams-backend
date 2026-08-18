import { relations } from 'drizzle-orm';
import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const uiPreferences = pgTable('ui_preferences', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),

  fontScale: text('font_scale').default('md').notNull(),
  density: text('density').default('comfortable').notNull(),
  radius: text('radius').default('md').notNull(),
  accent: text('accent').default('default').notNull(),
  contentWidth: text('content_width').default('default').notNull(),
  reducedMotion: boolean('reduced_motion').default(false).notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const uiPreferencesRelations = relations(uiPreferences, ({ one }) => ({
  user: one(user, {
    fields: [uiPreferences.userId],
    references: [user.id],
  }),
}));
