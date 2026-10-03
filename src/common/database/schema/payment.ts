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
import { courses } from './courses';
import { courseModules, moduleBundles } from './course-modules';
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
    proofImage: text('proof_image'),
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

export const transactionModules = pgTable(
  'transaction_modules',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('uq_transaction_module').on(t.transactionId, t.moduleId)],
);

export const transactionBundles = pgTable(
  'transaction_bundles',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    bundleId: integer('bundle_id')
      .notNull()
      .references(() => moduleBundles.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('uq_transaction_bundle').on(t.transactionId, t.bundleId)],
);

export const moduleEnrollments = pgTable(
  'module_enrollments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),

    status: enrollmentStatusEnum('status').notNull().default('active'),
    pricePaid: numeric('price_paid', { precision: 10, scale: 2 }),

    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    uniqueIndex('uq_module_enrollment_student_module').on(
      t.studentId,
      t.moduleId,
    ),
    index('idx_module_enrollments_course').on(t.courseId),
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

export const transactionModulesRelations = relations(
  transactionModules,
  ({ one }) => ({
    transaction: one(transactions, {
      fields: [transactionModules.transactionId],
      references: [transactions.id],
    }),
    module: one(courseModules, {
      fields: [transactionModules.moduleId],
      references: [courseModules.id],
    }),
  }),
);

export const transactionBundlesRelations = relations(
  transactionBundles,
  ({ one }) => ({
    transaction: one(transactions, {
      fields: [transactionBundles.transactionId],
      references: [transactions.id],
    }),
    bundle: one(moduleBundles, {
      fields: [transactionBundles.bundleId],
      references: [moduleBundles.id],
    }),
  }),
);

export const moduleEnrollmentsRelations = relations(
  moduleEnrollments,
  ({ one }) => ({
    student: one(user, {
      fields: [moduleEnrollments.studentId],
      references: [user.id],
    }),
    module: one(courseModules, {
      fields: [moduleEnrollments.moduleId],
      references: [courseModules.id],
    }),
    course: one(courses, {
      fields: [moduleEnrollments.courseId],
      references: [courses.id],
    }),
  }),
);
