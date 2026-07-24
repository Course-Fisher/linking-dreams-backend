import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { instructorProfiles } from './instructor-profile';

export const instructorReviewAuthorRoleEnum = pgEnum(
  'instructor_review_author_role',
  ['admin', 'instructor'],
);

export const instructorReviewEventKindEnum = pgEnum(
  'instructor_review_event_kind',
  ['message', 'submitted', 'approved', 'rejected', 'resubmitted'],
);

export const instructorReviewEvents = pgTable(
  'instructor_review_events',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => instructorProfiles.id, { onDelete: 'cascade' }),
    authorId: text('author_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    authorRole: instructorReviewAuthorRoleEnum('author_role').notNull(),
    kind: instructorReviewEventKindEnum('kind').notNull().default('message'),
    scope: text().notNull().default('profile'),
    message: text(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_instructor_review_events_profile_created').on(
      t.profileId,
      t.createdAt,
    ),
  ],
);

export const instructorReviewEventsRelations = relations(
  instructorReviewEvents,
  ({ one }) => ({
    profile: one(instructorProfiles, {
      fields: [instructorReviewEvents.profileId],
      references: [instructorProfiles.id],
    }),
    author: one(user, {
      fields: [instructorReviewEvents.authorId],
      references: [user.id],
    }),
  }),
);
