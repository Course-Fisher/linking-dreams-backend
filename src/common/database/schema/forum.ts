import { relations } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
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
import { contentScopeEnum, courses, lessons, sections } from './courses';

export const forumThreadTypeEnum = pgEnum('forum_thread_type', [
  'question',
  'discussion',
  'announcement',
]);

export const forumVoteTargetEnum = pgEnum('forum_vote_target', [
  'thread',
  'post',
]);
export const forumReportTargetEnum = pgEnum('forum_report_target', [
  'thread',
  'post',
]);
export const forumReportStatusEnum = pgEnum('forum_report_status', [
  'open',
  'actioned',
  'dismissed',
]);

export const forumThreads = pgTable(
  'forum_threads',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    scope: contentScopeEnum('scope').notNull().default('course'),
    sectionId: integer('section_id').references(() => sections.id, {
      onDelete: 'cascade',
    }),
    lessonId: integer('lesson_id').references(() => lessons.id, {
      onDelete: 'set null',
    }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    type: forumThreadTypeEnum('type').notNull().default('discussion'),
    title: varchar({ length: 255 }).notNull(),
    body: text().notNull(),

    isPinned: boolean('is_pinned').default(false).notNull(),
    isLocked: boolean('is_locked').default(false).notNull(),

    isHidden: boolean('is_hidden').default(false).notNull(),
    hiddenById: text('hidden_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    hiddenAt: timestamp('hidden_at'),
    hiddenReason: varchar('hidden_reason', { length: 255 }),

    upvoteCount: integer('upvote_count').default(0).notNull(),
    replyCount: integer('reply_count').default(0).notNull(),
    lastActivityAt: timestamp('last_activity_at').defaultNow().notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_forum_threads_course_activity').on(t.courseId, t.lastActivityAt),
    index('idx_forum_threads_course_hidden').on(t.courseId, t.isHidden),
    index('idx_forum_threads_section').on(t.sectionId),
    index('idx_forum_threads_lesson').on(t.lessonId),
    index('idx_forum_threads_author').on(t.authorId),
  ],
);

export const forumPosts = pgTable(
  'forum_posts',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    threadId: integer('thread_id')
      .notNull()
      .references(() => forumThreads.id, { onDelete: 'cascade' }),
    parentId: integer('parent_id').references(
      (): AnyPgColumn => forumPosts.id,
      { onDelete: 'cascade' },
    ),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    body: text().notNull(),
    depth: integer('depth').default(0).notNull(),
    isAnswer: boolean('is_answer').default(false).notNull(),

    isHidden: boolean('is_hidden').default(false).notNull(),
    hiddenById: text('hidden_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    hiddenAt: timestamp('hidden_at'),
    hiddenReason: varchar('hidden_reason', { length: 255 }),

    upvoteCount: integer('upvote_count').default(0).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_forum_posts_thread_created').on(t.threadId, t.createdAt),
    index('idx_forum_posts_parent').on(t.parentId),
    index('idx_forum_posts_author').on(t.authorId),
  ],
);

export const forumVotes = pgTable(
  'forum_votes',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    targetType: forumVoteTargetEnum('target_type').notNull(),
    targetId: integer('target_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_forum_vote_target_user').on(
      t.targetType,
      t.targetId,
      t.userId,
    ),
    index('idx_forum_votes_user_target').on(
      t.userId,
      t.targetType,
      t.targetId,
    ),
  ],
);

export const forumReports = pgTable(
  'forum_reports',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    targetType: forumReportTargetEnum('target_type').notNull(),
    targetId: integer('target_id').notNull(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    reason: varchar({ length: 64 }).notNull(),
    details: text(),

    status: forumReportStatusEnum('status').notNull().default('open'),
    resolvedById: text('resolved_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    resolvedAt: timestamp('resolved_at'),
    resolutionNote: varchar('resolution_note', { length: 255 }),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_forum_reports_course_status').on(t.courseId, t.status),
    index('idx_forum_reports_target').on(t.targetType, t.targetId),
    uniqueIndex('uq_forum_report_target_reporter').on(
      t.targetType,
      t.targetId,
      t.reporterId,
    ),
  ],
);

export const forumThreadsRelations = relations(
  forumThreads,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [forumThreads.courseId],
      references: [courses.id],
    }),
    section: one(sections, {
      fields: [forumThreads.sectionId],
      references: [sections.id],
    }),
    lesson: one(lessons, {
      fields: [forumThreads.lessonId],
      references: [lessons.id],
    }),
    author: one(user, {
      fields: [forumThreads.authorId],
      references: [user.id],
      relationName: 'forumThreadAuthor',
    }),
    hiddenBy: one(user, {
      fields: [forumThreads.hiddenById],
      references: [user.id],
      relationName: 'forumThreadHiddenBy',
    }),
    posts: many(forumPosts),
  }),
);

export const forumPostsRelations = relations(forumPosts, ({ one, many }) => ({
  thread: one(forumThreads, {
    fields: [forumPosts.threadId],
    references: [forumThreads.id],
  }),
  author: one(user, {
    fields: [forumPosts.authorId],
    references: [user.id],
    relationName: 'forumPostAuthor',
  }),
  hiddenBy: one(user, {
    fields: [forumPosts.hiddenById],
    references: [user.id],
    relationName: 'forumPostHiddenBy',
  }),
  parent: one(forumPosts, {
    fields: [forumPosts.parentId],
    references: [forumPosts.id],
    relationName: 'forumPostParent',
  }),
  children: many(forumPosts, { relationName: 'forumPostParent' }),
}));

export const forumVotesRelations = relations(forumVotes, ({ one }) => ({
  user: one(user, {
    fields: [forumVotes.userId],
    references: [user.id],
  }),
}));

export const forumReportsRelations = relations(forumReports, ({ one }) => ({
  course: one(courses, {
    fields: [forumReports.courseId],
    references: [courses.id],
  }),
  reporter: one(user, {
    fields: [forumReports.reporterId],
    references: [user.id],
    relationName: 'forumReportReporter',
  }),
  resolvedBy: one(user, {
    fields: [forumReports.resolvedById],
    references: [user.id],
    relationName: 'forumReportResolvedBy',
  }),
}));
