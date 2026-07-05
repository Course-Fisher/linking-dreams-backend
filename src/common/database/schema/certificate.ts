import { relations } from 'drizzle-orm';
import {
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
