import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { courses } from './courses';

export const certificates = pgTable(
  'certificates',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),

    uid: varchar({ length: 36 }).notNull().unique(),

    issuedAt: timestamp('issued_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_certificate_student_course').on(t.studentId, t.courseId),
  ],
);

export const certificatesRelations = relations(certificates, ({ one }) => ({
  student: one(user, {
    fields: [certificates.studentId],
    references: [user.id],
  }),
  course: one(courses, {
    fields: [certificates.courseId],
    references: [courses.id],
  }),
}));

export const certificateTemplates = pgTable('certificate_templates', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  courseId: integer('course_id')
    .notNull()
    .unique()
    .references(() => courses.id, { onDelete: 'cascade' }),

  title: varchar({ length: 255 })
    .notNull()
    .default('Certificate of Completion'),
  body: text()
    .notNull()
    .default(
      'This is to certify that {studentName} has successfully completed the course {courseName}.',
    ),

  signatureName: varchar('signature_name', { length: 255 }),
  signatureTitle: varchar('signature_title', { length: 255 }),
  signatureImageUrl: text('signature_image_url'),
  signatureImagePublicId: text('signature_image_public_id'),
  logoImageUrl: text('logo_image_url'),
  logoImagePublicId: text('logo_image_public_id'),

  accentColor: varchar('accent_color', { length: 32 })
    .notNull()
    .default('#4f46e5'),
  isActive: boolean('is_active').notNull().default(true),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const certificateTemplatesRelations = relations(
  certificateTemplates,
  ({ one }) => ({
    course: one(courses, {
      fields: [certificateTemplates.courseId],
      references: [courses.id],
    }),
  }),
);
