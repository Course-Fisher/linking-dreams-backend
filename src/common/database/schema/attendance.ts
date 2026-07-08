import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { courses, sections, contentScopeEnum } from './courses';

export const attendanceStatusEnum = pgEnum('attendance_status', [
  'present',
  'absent',
  'late',
]);

export const classSessions = pgTable(
  'class_sessions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id').references(() => sections.id, {
      onDelete: 'cascade',
    }),
    scope: contentScopeEnum('scope').notNull().default('course'),
    title: varchar({ length: 255 }).notNull(),
    scheduledAt: timestamp('scheduled_at').notNull(),
    durationMinutes: integer('duration_minutes'),
    meetingUrl: text('meeting_url'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_class_sessions_course').on(t.courseId),
    index('idx_class_sessions_section').on(t.sectionId),
    index('idx_class_sessions_scheduled').on(t.scheduledAt),
  ],
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => classSessions.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: attendanceStatusEnum('status').notNull().default('absent'),
    markedById: text('marked_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    markedAt: timestamp('marked_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_attendance_session_student').on(t.sessionId, t.studentId),
  ],
);

export const classSessionsRelations = relations(
  classSessions,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [classSessions.courseId],
      references: [courses.id],
    }),
    section: one(sections, {
      fields: [classSessions.sectionId],
      references: [sections.id],
    }),
    records: many(attendanceRecords),
  }),
);

export const attendanceRecordsRelations = relations(
  attendanceRecords,
  ({ one }) => ({
    session: one(classSessions, {
      fields: [attendanceRecords.sessionId],
      references: [classSessions.id],
    }),
    student: one(user, {
      fields: [attendanceRecords.studentId],
      references: [user.id],
    }),
    markedBy: one(user, {
      fields: [attendanceRecords.markedById],
      references: [user.id],
    }),
  }),
);
