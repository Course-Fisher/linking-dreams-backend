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
import { transactions } from './commerce';
import { courses } from './courses';
import { courseModules } from './course-modules';
import { settlements } from './settlement';

export const ledgerEntryTypeEnum = pgEnum('ledger_entry_type', [
  'sale',
  'refund',
  'payout',
  'adjustment',
]);

export const ledgerDirectionEnum = pgEnum('ledger_direction', [
  'credit',
  'debit',
]);

export const ledgerSourceTypeEnum = pgEnum('ledger_source_type', [
  'transaction',
  'enrollment',
  'module_enrollment',
  'refund_request',
  'settlement',
  'manual',
]);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),

    instructorId: text('instructor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    type: ledgerEntryTypeEnum('type').notNull(),
    direction: ledgerDirectionEnum('direction').notNull(),

    grossAmount: numeric('gross_amount', { precision: 10, scale: 2 })
      .notNull()
      .default('0'),
    splitPercentage: numeric('split_percentage', { precision: 5, scale: 2 })
      .notNull()
      .default('0'),
    amount: numeric({ precision: 10, scale: 2 }).notNull(),

    courseId: integer('course_id').references(() => courses.id, {
      onDelete: 'set null',
    }),
    moduleId: integer('module_id').references(() => courseModules.id, {
      onDelete: 'set null',
    }),
    studentId: text('student_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    transactionId: integer('transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),

    sourceType: ledgerSourceTypeEnum('source_type').notNull(),
    sourceId: text('source_id').notNull(),

    settlementId: integer('settlement_id').references(() => settlements.id, {
      onDelete: 'set null',
    }),

    createdById: text('created_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    note: text(),

    occurredAt: timestamp('occurred_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_ledger_source').on(t.sourceType, t.sourceId, t.type),
    index('idx_ledger_instructor_occurred').on(t.instructorId, t.occurredAt),
    index('idx_ledger_settlement').on(t.settlementId),
    index('idx_ledger_instructor_settlement_type').on(
      t.instructorId,
      t.settlementId,
      t.type,
    ),
    index('idx_ledger_unsettled').on(t.instructorId, t.settlementId),
  ],
);

export const ledgerEntriesRelations = relations(ledgerEntries, ({ one }) => ({
  instructor: one(user, {
    fields: [ledgerEntries.instructorId],
    references: [user.id],
  }),
  student: one(user, {
    fields: [ledgerEntries.studentId],
    references: [user.id],
  }),
  createdBy: one(user, {
    fields: [ledgerEntries.createdById],
    references: [user.id],
  }),
  course: one(courses, {
    fields: [ledgerEntries.courseId],
    references: [courses.id],
  }),
  module: one(courseModules, {
    fields: [ledgerEntries.moduleId],
    references: [courseModules.id],
  }),
  transaction: one(transactions, {
    fields: [ledgerEntries.transactionId],
    references: [transactions.id],
  }),
  settlement: one(settlements, {
    fields: [ledgerEntries.settlementId],
    references: [settlements.id],
  }),
}));

export type LedgerEntry = typeof ledgerEntries.$inferSelect;
export type NewLedgerEntry = typeof ledgerEntries.$inferInsert;
