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
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { courses } from './courses';

export const enrollmentStatusEnum = pgEnum('enrollment_status', [
  'active',
  'completed',
  'cancelled',
  'refunded',
]);

export const enrollmentAccessTypeEnum = pgEnum('enrollment_access_type', [
  'free',
  'partial',
  'full',
]);

export const transactionStatusEnum = pgEnum('transaction_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
]);

export const crnCounters = pgTable('crn_counters', {
  courseId: integer('course_id')
    .primaryKey()
    .references(() => courses.id, { onDelete: 'cascade' }),
  nextCrn: integer('next_crn').notNull().default(1),
});

export const transactions = pgTable(
  'transactions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    amount: numeric({ precision: 10, scale: 2 }).notNull(),
    originalAmount: numeric('original_amount', { precision: 10, scale: 2 }),
    discountAmount: numeric('discount_amount', { precision: 10, scale: 2 })
      .default('0')
      .notNull(),
    couponId: integer('coupon_id'),
    status: transactionStatusEnum('status').notNull().default('pending'),
    remarks: text(),
    adminRemarks: text('admin_remarks'),
    reviewedById: text('reviewed_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at'),
    paymentProofUrl: text('payment_proof_url'),
    paymentProofPublicId: text('payment_proof_public_id'),
    contactPhone: varchar('contact_phone', { length: 32 }),
    billImage: text('bill_image'),
    billImagePublicId: text('bill_image_public_id'),
    systemImage: text('system_image'),
    systemImagePublicId: text('system_image_public_id'),
    invoiceImage: text('invoice_image'),
    invoiceImagePublicId: text('invoice_image_public_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_transactions_student_course').on(t.studentId, t.courseId),
    index('idx_transactions_course').on(t.courseId),
    index('idx_transactions_status').on(t.status),
  ],
);

export const enrollments = pgTable(
  'enrollments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),

    status: enrollmentStatusEnum('status').notNull().default('active'),
    accessType: enrollmentAccessTypeEnum('access_type')
      .notNull()
      .default('full'),
    pricePaid: numeric('price_paid', { precision: 10, scale: 2 }),
    crn: integer('crn').notNull(),

    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    uniqueIndex('uq_enrollment_student_course').on(t.studentId, t.courseId),
    index('idx_enrollments_course').on(t.courseId),
    uniqueIndex('uq_enrollment_course_crn').on(t.courseId, t.crn),
  ],
);

export const transactionsRelations = relations(transactions, ({ one }) => ({
  student: one(user, {
    fields: [transactions.studentId],
    references: [user.id],
  }),
  course: one(courses, {
    fields: [transactions.courseId],
    references: [courses.id],
  }),
  reviewedBy: one(user, {
    fields: [transactions.reviewedById],
    references: [user.id],
  }),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  student: one(user, {
    fields: [enrollments.studentId],
    references: [user.id],
  }),
  course: one(courses, {
    fields: [enrollments.courseId],
    references: [courses.id],
  }),
}));
