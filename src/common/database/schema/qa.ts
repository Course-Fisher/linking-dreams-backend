import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { courses, lessons, sections, contentScopeEnum } from './courses';

export const courseQuestions = pgTable(
  'course_questions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id').references(() => sections.id, {
      onDelete: 'cascade',
    }),
    scope: contentScopeEnum('scope').notNull().default('course'),
    lessonId: integer('lesson_id').references(() => lessons.id, {
      onDelete: 'set null',
    }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    title: varchar({ length: 255 }).notNull(),
    body: text().notNull(),
    isResolved: boolean('is_resolved').default(false).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_course_questions_course').on(t.courseId),
    index('idx_course_questions_section').on(t.sectionId),
  ],
);

export const courseAnswers = pgTable(
  'course_answers',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    questionId: integer('question_id')
      .notNull()
      .references(() => courseQuestions.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    body: text().notNull(),
    isAccepted: boolean('is_accepted').default(false).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_course_answers_question').on(t.questionId)],
);

export const courseQuestionsRelations = relations(
  courseQuestions,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [courseQuestions.courseId],
      references: [courses.id],
    }),
    section: one(sections, {
      fields: [courseQuestions.sectionId],
      references: [sections.id],
    }),
    lesson: one(lessons, {
      fields: [courseQuestions.lessonId],
      references: [lessons.id],
    }),
    author: one(user, {
      fields: [courseQuestions.authorId],
      references: [user.id],
    }),
    answers: many(courseAnswers),
  }),
);

export const courseAnswersRelations = relations(courseAnswers, ({ one }) => ({
  question: one(courseQuestions, {
    fields: [courseAnswers.questionId],
    references: [courseQuestions.id],
  }),
  author: one(user, {
    fields: [courseAnswers.authorId],
    references: [user.id],
  }),
}));
