import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { courses, sections } from './courses';
import { enrollmentStatusEnum, transactions } from './commerce';

export const paymentProviderEnum = pgEnum('payment_provider', [
  'esewa',
  'esewa_sdk',
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'initiated',
  'pending',
  'completed',
  'failed',
  'canceled',
]);

export const payments = pgTable(
  'payments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    provider: paymentProviderEnum('provider').notNull(),
    providerRef: text('provider_ref').notNull().unique(),
    providerTxnId: text('provider_txn_id'),
    amount: numeric({ precision: 10, scale: 2 }).notNull(),
    status: paymentStatusEnum('status').notNull().default('initiated'),
    rawResponse: jsonb('raw_response'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_payments_transaction').on(t.transactionId),
    index('idx_payments_status').on(t.status),
  ],
);

export const couponTypeEnum = pgEnum('coupon_type', ['percentage', 'fixed']);

export const refundStatusEnum = pgEnum('refund_status', [
  'pending',
  'approved',
  'rejected',
]);

export const coupons = pgTable(
  'coupons',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    code: varchar({ length: 64 }).notNull().unique(),
    type: couponTypeEnum('type').notNull(),
    value: numeric({ precision: 10, scale: 2 }).notNull(),

    maxRedemptions: integer('max_redemptions'),
    perUserLimit: integer('per_user_limit').notNull().default(1),
    minAmount: numeric('min_amount', { precision: 10, scale: 2 }),

    validFrom: timestamp('valid_from'),
    validUntil: timestamp('valid_until'),
    isActive: boolean('is_active').default(true).notNull(),

    createdById: text('created_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_coupons_active').on(t.isActive)],
);

export const couponCourses = pgTable(
  'coupon_courses',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    couponId: integer('coupon_id')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
  },
  (t) => [
    uniqueIndex('uq_coupon_course').on(t.couponId, t.courseId),
    index('idx_coupon_courses_course').on(t.courseId),
  ],
);

export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    couponId: integer('coupon_id')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    discountAmount: numeric('discount_amount', {
      precision: 10,
      scale: 2,
    }).notNull(),
    redeemedAt: timestamp('redeemed_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_coupon_redemptions_coupon_student').on(t.couponId, t.studentId),
  ],
);

export const refundRequests = pgTable(
  'refund_requests',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    reason: text().notNull(),
    status: refundStatusEnum('status').notNull().default('pending'),
    adminRemarks: text('admin_remarks'),
    reviewedById: text('reviewed_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_refund_requests_transaction').on(t.transactionId),
    index('idx_refund_requests_status').on(t.status),
  ],
);

export const transactionSections = pgTable(
  'transaction_sections',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
  },
  (t) => [
    uniqueIndex('uq_transaction_section').on(t.transactionId, t.sectionId),
  ],
);

export const sectionEnrollments = pgTable(
  'section_enrollments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),

    status: enrollmentStatusEnum('status').notNull().default('active'),
    pricePaid: numeric('price_paid', { precision: 10, scale: 2 }),

    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    uniqueIndex('uq_section_enrollment_student_section').on(
      t.studentId,
      t.sectionId,
    ),
    index('idx_section_enrollments_course').on(t.courseId),
  ],
);

export const paymentsRelations = relations(payments, ({ one }) => ({
  transaction: one(transactions, {
    fields: [payments.transactionId],
    references: [transactions.id],
  }),
}));

export const couponsRelations = relations(coupons, ({ one, many }) => ({
  createdBy: one(user, {
    fields: [coupons.createdById],
    references: [user.id],
  }),
  courses: many(couponCourses),
  redemptions: many(couponRedemptions),
}));

export const couponCoursesRelations = relations(couponCourses, ({ one }) => ({
  coupon: one(coupons, {
    fields: [couponCourses.couponId],
    references: [coupons.id],
  }),
  course: one(courses, {
    fields: [couponCourses.courseId],
    references: [courses.id],
  }),
}));

export const couponRedemptionsRelations = relations(
  couponRedemptions,
  ({ one }) => ({
    coupon: one(coupons, {
      fields: [couponRedemptions.couponId],
      references: [coupons.id],
    }),
    student: one(user, {
      fields: [couponRedemptions.studentId],
      references: [user.id],
    }),
    transaction: one(transactions, {
      fields: [couponRedemptions.transactionId],
      references: [transactions.id],
    }),
  }),
);

export const refundRequestsRelations = relations(refundRequests, ({ one }) => ({
  transaction: one(transactions, {
    fields: [refundRequests.transactionId],
    references: [transactions.id],
  }),
  student: one(user, {
    fields: [refundRequests.studentId],
    references: [user.id],
  }),
  reviewedBy: one(user, {
    fields: [refundRequests.reviewedById],
    references: [user.id],
  }),
}));

export const transactionSectionsRelations = relations(
  transactionSections,
  ({ one }) => ({
    transaction: one(transactions, {
      fields: [transactionSections.transactionId],
      references: [transactions.id],
    }),
    section: one(sections, {
      fields: [transactionSections.sectionId],
      references: [sections.id],
    }),
  }),
);

export const sectionEnrollmentsRelations = relations(
  sectionEnrollments,
  ({ one }) => ({
    student: one(user, {
      fields: [sectionEnrollments.studentId],
      references: [user.id],
    }),
    section: one(sections, {
      fields: [sectionEnrollments.sectionId],
      references: [sections.id],
    }),
    course: one(courses, {
      fields: [sectionEnrollments.courseId],
      references: [courses.id],
    }),
  }),
);
