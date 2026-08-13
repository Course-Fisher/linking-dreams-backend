import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { enrollments } from './commerce';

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
    invoiceImage: text('invoice_image'),
    invoiceImagePublicId: text('invoice_image_public_id'),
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
