import { relations } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { courses } from './courses';

export const courseChatMessages = pgTable(
  'course_chat_messages',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentId: integer('parent_id').references(
      (): AnyPgColumn => courseChatMessages.id,
      { onDelete: 'set null' },
    ),

    body: text().notNull(),
    isEdited: boolean('is_edited').default(false).notNull(),
    editedAt: timestamp('edited_at'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_course_chat_messages_course_id').on(t.courseId, t.id),
    index('idx_course_chat_messages_parent').on(t.parentId),
    index('idx_course_chat_messages_author').on(t.authorId),
  ],
);

export const courseChatReads = pgTable(
  'course_chat_reads',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lastReadMessageId: integer('last_read_message_id').references(
      () => courseChatMessages.id,
      { onDelete: 'set null' },
    ),
    lastReadAt: timestamp('last_read_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('uq_course_chat_read_course_user').on(t.courseId, t.userId),
    index('idx_course_chat_reads_user').on(t.userId),
  ],
);

export const courseChatMessagesRelations = relations(
  courseChatMessages,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [courseChatMessages.courseId],
      references: [courses.id],
    }),
    author: one(user, {
      fields: [courseChatMessages.authorId],
      references: [user.id],
    }),
    parent: one(courseChatMessages, {
      fields: [courseChatMessages.parentId],
      references: [courseChatMessages.id],
      relationName: 'courseChatMessageParent',
    }),
    replies: many(courseChatMessages, {
      relationName: 'courseChatMessageParent',
    }),
  }),
);

export const courseChatReadsRelations = relations(
  courseChatReads,
  ({ one }) => ({
    course: one(courses, {
      fields: [courseChatReads.courseId],
      references: [courses.id],
    }),
    user: one(user, {
      fields: [courseChatReads.userId],
      references: [user.id],
    }),
    lastReadMessage: one(courseChatMessages, {
      fields: [courseChatReads.lastReadMessageId],
      references: [courseChatMessages.id],
    }),
  }),
);
