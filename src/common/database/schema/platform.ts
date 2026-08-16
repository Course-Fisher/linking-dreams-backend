import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const notificationTypeEnum = pgEnum('notification_type', [
  'announcement',
  'review',
  'enrollment',
  'course_published',
  'course_unpublished',
  'course_rejected',
  'course_review_reply',
  'course_review_submitted',
  'course_completed',
  'transaction_initiated',
  'transaction_completed',
  'welcome',
  'instructor_application',
  'instructor_approved',
  'certificate_issued',
  'quiz_passed',
  'qa_question',
  'qa_answer',
  'refund_requested',
  'refund_approved',
  'refund_rejected',
  'student_checked_in',
  'module_published',
  'module_assignment',
  'module_assignment_submitted',
  'module_note',
  'module_resource',
  'module_announcement',
  'module_query',
  'payout_released',
  'offer_responded',
  'forum_thread',
  'forum_reply',
  'forum_reported',
  'forum_moderated',
]);

export const notifications = pgTable(
  'notifications',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    relatedId: integer('related_id'),
    message: text().notNull(),
    imageUrl: text('image_url'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_notifications_user_created').on(t.userId, t.createdAt)],
);

export const deviceTokens = pgTable(
  'device_tokens',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    platform: varchar({ length: 16 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_device_tokens_user').on(t.userId)],
);

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(user, {
    fields: [notifications.userId],
    references: [user.id],
  }),
}));
