import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { lessons } from './courses';

export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lessonId: integer('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),

    isCompleted: boolean('is_completed').default(false).notNull(),
    watchedSeconds: integer('watched_seconds').default(0).notNull(),
    lastWatchedAt: timestamp('last_watched_at'),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    uniqueIndex('uq_progress_student_lesson').on(t.studentId, t.lessonId),
    index('idx_progress_lesson').on(t.lessonId),
  ],
);

export const lessonProgressRelations = relations(
  lessonProgress,
  ({ one }) => ({
    student: one(user, {
      fields: [lessonProgress.studentId],
      references: [user.id],
    }),
    lesson: one(lessons, {
      fields: [lessonProgress.lessonId],
      references: [lessons.id],
    }),
  }),
);
