import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { courses } from './courses';

export const reviewAuthorRoleEnum = pgEnum('course_review_author_role', [
  'admin',
  'instructor',
]);

export const courseReviewEventStatusEnum = pgEnum(
  'course_review_event_status',
  ['pending', 'accepted', 'countered', 'rejected'],
);

export const courseReviewEvents = pgTable(
  'course_review_events',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    authorRole: reviewAuthorRoleEnum('author_role').notNull(),
    message: text(),
    percentage: numeric({ precision: 5, scale: 2 }),
    status: courseReviewEventStatusEnum('status'),
    respondedById: text('responded_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    respondedAt: timestamp('responded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_course_review_events_course_created').on(
      t.courseId,
      t.createdAt,
    ),
  ],
);

export const courseReviewEventsRelations = relations(
  courseReviewEvents,
  ({ one }) => ({
    course: one(courses, {
      fields: [courseReviewEvents.courseId],
      references: [courses.id],
    }),
    author: one(user, {
      fields: [courseReviewEvents.authorId],
      references: [user.id],
    }),
    respondedBy: one(user, {
      fields: [courseReviewEvents.respondedById],
      references: [user.id],
    }),
  }),
);
