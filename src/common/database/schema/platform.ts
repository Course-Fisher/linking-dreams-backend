import { relations } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { courses } from './courses';
import { courseModules } from './course-modules';

export const notificationTypeEnum = pgEnum('notification_type', [
  'announcement',
  'review',
  'enrollment',
  'course_published',
  'course_unpublished',
  'course_rejected',
  'course_review_reply',
  'course_review_submitted',
  'course_price_split',
  'course_completed',
  'transaction_initiated',
  'transaction_completed',
  'transaction_rejected',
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
  'chat_message',
  'class_reminder',
  'class_cancelled',
  'promotion',
  'class_started',
  'class_rescheduled',
  'assignment_graded',
]);

export const notificationTargetEnum = pgEnum('notification_target', [
  'course',
  'module',
  'lesson',
  'transaction',
  'enrollment',
  'certificate',
  'assignment',
  'forum_thread',
  'qa_question',
  'chat',
  'profile',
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

    broadcastId: text('broadcast_id'),

    targetType: notificationTargetEnum('target_type'),
    targetCourseId: integer('target_course_id'),
    targetTab: varchar('target_tab', { length: 32 }),
    targetItemId: integer('target_item_id'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_notifications_user_created').on(t.userId, t.createdAt),
    index('idx_notifications_broadcast_id').on(t.broadcastId),
  ],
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

export const classReminderKindEnum = pgEnum('class_reminder_kind', [
  't_minus_60',
  'start',
]);

export const classReminderLog = pgTable(
  'class_reminder_log',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleId: integer('module_id').references(() => courseModules.id, {
      onDelete: 'cascade',
    }),
    classDate: date('class_date').notNull(),
    kind: classReminderKindEnum('kind').notNull(),
    sentAt: timestamp('sent_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_class_reminder_module_kind').on(t.moduleId, t.kind),
    index('idx_class_reminder_course_date').on(t.courseId, t.classDate),
  ],
);

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(user, {
    fields: [notifications.userId],
    references: [user.id],
  }),
}));

export const classReminderLogRelations = relations(
  classReminderLog,
  ({ one }) => ({
    course: one(courses, {
      fields: [classReminderLog.courseId],
      references: [courses.id],
    }),
    module: one(courseModules, {
      fields: [classReminderLog.moduleId],
      references: [courseModules.id],
    }),
  }),
);
