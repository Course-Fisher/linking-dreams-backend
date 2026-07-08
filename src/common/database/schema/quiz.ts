import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { courses, sections, contentScopeEnum } from './courses';

export const quizzes = pgTable(
  'quizzes',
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
    description: text(),

    passingScore: integer('passing_score').notNull().default(70),
    order: integer('order').notNull().default(0),
    isPublished: boolean('is_published').default(false).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_quizzes_course').on(t.courseId),
    index('idx_quizzes_section').on(t.sectionId),
  ],
);

export const quizQuestions = pgTable(
  'quiz_questions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    quizId: integer('quiz_id')
      .notNull()
      .references(() => quizzes.id, { onDelete: 'cascade' }),

    prompt: text().notNull(),
    points: integer().notNull().default(1),
    order: integer('order').notNull().default(0),

    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_quiz_questions_quiz').on(t.quizId)],
);

export const quizOptions = pgTable(
  'quiz_options',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    questionId: integer('question_id')
      .notNull()
      .references(() => quizQuestions.id, { onDelete: 'cascade' }),

    text: text().notNull(),
    isCorrect: boolean('is_correct').default(false).notNull(),
    order: integer('order').notNull().default(0),
  },
  (t) => [index('idx_quiz_options_question').on(t.questionId)],
);

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    quizId: integer('quiz_id')
      .notNull()
      .references(() => quizzes.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    score: integer().notNull(),
    passed: boolean().notNull(),

    answers: jsonb().$type<Record<string, number>>().notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_quiz_attempts_quiz_student').on(t.quizId, t.studentId),
  ],
);

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  course: one(courses, {
    fields: [quizzes.courseId],
    references: [courses.id],
  }),
  section: one(sections, {
    fields: [quizzes.sectionId],
    references: [sections.id],
  }),
  questions: many(quizQuestions),
  attempts: many(quizAttempts),
}));

export const quizQuestionsRelations = relations(
  quizQuestions,
  ({ one, many }) => ({
    quiz: one(quizzes, {
      fields: [quizQuestions.quizId],
      references: [quizzes.id],
    }),
    options: many(quizOptions),
  }),
);

export const quizOptionsRelations = relations(quizOptions, ({ one }) => ({
  question: one(quizQuestions, {
    fields: [quizOptions.questionId],
    references: [quizQuestions.id],
  }),
}));

export const quizAttemptsRelations = relations(quizAttempts, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizAttempts.quizId],
    references: [quizzes.id],
  }),
  student: one(user, {
    fields: [quizAttempts.studentId],
    references: [user.id],
  }),
}));
