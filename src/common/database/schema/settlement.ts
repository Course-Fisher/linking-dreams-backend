import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { enrollments } from './course';
import { instructorProfiles } from './instructor-profile';

export const splitOfferProposedByEnum = pgEnum('split_offer_proposed_by', [
  'admin',
  'instructor',
]);

export const splitOfferStatusEnum = pgEnum('split_offer_status', [
  'pending',
  'accepted',
  'countered',
  'rejected',
]);

export const splitOffers = pgTable(
  'split_offers',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => instructorProfiles.id, { onDelete: 'cascade' }),
    proposedBy: splitOfferProposedByEnum('proposed_by').notNull(),
    percentage: numeric({ precision: 5, scale: 2 }).notNull(),
    status: splitOfferStatusEnum('status').notNull().default('pending'),
    respondedById: text('responded_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    respondedAt: timestamp('responded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_split_offers_profile_created').on(t.profileId, t.createdAt),
  ],
);

export const settlements = pgTable(
  'settlements',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    instructorId: text('instructor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    amount: numeric({ precision: 10, scale: 2 }).notNull(),
    releasedById: text('released_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_settlements_instructor').on(t.instructorId)],
);

export const settlementEnrollments = pgTable(
  'settlement_enrollments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    settlementId: integer('settlement_id')
      .notNull()
      .references(() => settlements.id, { onDelete: 'cascade' }),
    enrollmentId: integer('enrollment_id')
      .notNull()
      .references(() => enrollments.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('uq_settlement_enrollment').on(t.enrollmentId)],
);

export const splitOffersRelations = relations(splitOffers, ({ one }) => ({
  profile: one(instructorProfiles, {
    fields: [splitOffers.profileId],
    references: [instructorProfiles.id],
  }),
  respondedBy: one(user, {
    fields: [splitOffers.respondedById],
    references: [user.id],
  }),
}));

export const settlementsRelations = relations(settlements, ({ one, many }) => ({
  instructor: one(user, {
    fields: [settlements.instructorId],
    references: [user.id],
  }),
  releasedBy: one(user, {
    fields: [settlements.releasedById],
    references: [user.id],
  }),
  enrollments: many(settlementEnrollments),
}));

export const settlementEnrollmentsRelations = relations(
  settlementEnrollments,
  ({ one }) => ({
    settlement: one(settlements, {
      fields: [settlementEnrollments.settlementId],
      references: [settlements.id],
    }),
    enrollment: one(enrollments, {
      fields: [settlementEnrollments.enrollmentId],
      references: [enrollments.id],
    }),
  }),
);
