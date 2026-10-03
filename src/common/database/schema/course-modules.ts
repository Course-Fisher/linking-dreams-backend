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
import { courses, resourceTypeEnum } from './courses';
import { attendanceStatusEnum } from './attendance';
import { documents } from './learning-content';

export const moduleStatusEnum = pgEnum('module_status', [
  'draft',
  'scheduled',
  'live',
  'completed',
  'cancelled',
  'upcoming',
]);

export const moduleContentScopeEnum = pgEnum('module_content_scope', [
  'module',
  'student',
]);

export const moduleTypeEnum = pgEnum('module_type', [
  'regular',
  'offer',
  'payment',
  'notification',
  'ad',
]);

export const moduleBundles = pgTable(
  'module_bundles',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: varchar({ length: 255 }),
    price: numeric({ precision: 10, scale: 2 }).notNull(),
    order: integer('order').notNull().default(0),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_module_bundles_course').on(t.courseId)],
);

export const courseModules = pgTable(
  'course_modules',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    bundleId: integer('bundle_id').references(() => moduleBundles.id, {
      onDelete: 'set null',
    }),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    order: integer('order').notNull().default(0),

    type: moduleTypeEnum('type').notNull().default('regular'),
    offerData: jsonb('offer_data').$type<{
      ctaUrl?: string;
      choices?: Array<{
        id: string;
        label: string;
        description?: string;
        couponId?: number;
      }>;
      image?: string;
      layout?: 'cta' | 'choices' | 'info';
    }>(),

    joinClassUrl: text('join_class_url'),
    recordedClassUrl: text('recorded_class_url'),
    locationName: text('location_name'),
    reportingTime: text('reporting_time'),

    liveStartedAt: timestamp('live_started_at', { withTimezone: true }),
    liveEndedAt: timestamp('live_ended_at', { withTimezone: true }),

    isPublished: boolean('is_published').default(false).notNull(),
    status: moduleStatusEnum('status').notNull().default('draft'),
    price: numeric({ precision: 10, scale: 2 }),

    cancellationReason: text('cancellation_reason'),
    cancelledAt: timestamp('cancelled_at'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [
    index('idx_course_modules_course').on(t.courseId),
    index('idx_course_modules_bundle').on(t.bundleId),
  ],
);

export const moduleNotes = pgTable(
  'module_notes',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    scope: moduleContentScopeEnum('scope').notNull().default('module'),
    title: varchar({ length: 255 }).notNull(),
    content: text().notNull(),
    isPublished: boolean('is_published').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [
    index('idx_module_notes_module').on(t.moduleId),
    index('idx_module_notes_course').on(t.courseId),
  ],
);

export const moduleNoteRecipients = pgTable(
  'module_note_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    noteId: integer('note_id')
      .notNull()
      .references(() => moduleNotes.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_note_recipient_note_student').on(
      t.noteId,
      t.studentId,
    ),
    index('idx_module_note_recipients_student').on(t.studentId),
  ],
);

export const moduleResources = pgTable(
  'module_resources',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    scope: moduleContentScopeEnum('scope').notNull().default('module'),
    type: resourceTypeEnum('type').notNull().default('link'),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    url: text(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    order: integer().notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [
    index('idx_module_resources_module').on(t.moduleId),
    index('idx_module_resources_course').on(t.courseId),
  ],
);

export const moduleResourceRecipients = pgTable(
  'module_resource_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    resourceId: integer('resource_id')
      .notNull()
      .references(() => moduleResources.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_resource_recipient_resource_student').on(
      t.resourceId,
      t.studentId,
    ),
    index('idx_module_resource_recipients_student').on(t.studentId),
  ],
);

export const moduleAssignments = pgTable(
  'module_assignments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    dueAt: timestamp('due_at'),
    maxScore: integer('max_score'),
    order: integer().notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [
    index('idx_module_assignments_module').on(t.moduleId),
    index('idx_module_assignments_course').on(t.courseId),
  ],
);

export const moduleAssignmentRecipients = pgTable(
  'module_assignment_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    assignmentId: integer('assignment_id')
      .notNull()
      .references(() => moduleAssignments.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_assignment_recipient_assignment_student').on(
      t.assignmentId,
      t.studentId,
    ),
    index('idx_module_assignment_recipients_student').on(t.studentId),
  ],
);

export const submissionStatusEnumForModules = pgEnum(
  'module_submission_status',
  ['submitted', 'graded'],
);

export const moduleAssignmentSubmissions = pgTable(
  'module_assignment_submissions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    assignmentId: integer('assignment_id')
      .notNull()
      .references(() => moduleAssignments.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    documentId: integer('document_id').references(() => documents.id, {
      onDelete: 'set null',
    }),
    status: submissionStatusEnumForModules('status')
      .notNull()
      .default('submitted'),
    score: numeric({ precision: 6, scale: 2 }),
    gradedAt: timestamp('graded_at'),
    gradedById: text('graded_by_id').references(() => user.id),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_submission_assignment_student').on(
      t.assignmentId,
      t.studentId,
    ),
  ],
);

export const moduleAnnouncements = pgTable(
  'module_announcements',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    scope: moduleContentScopeEnum('scope').notNull().default('module'),
    title: varchar({ length: 255 }).notNull(),
    content: text().notNull(),
    url: text(),
    isPublished: boolean('is_published').default(false).notNull(),
    publishedAt: timestamp('published_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [
    index('idx_module_announcements_module').on(t.moduleId),
    index('idx_module_announcements_course').on(t.courseId),
  ],
);

export const moduleAnnouncementRecipients = pgTable(
  'module_announcement_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    announcementId: integer('announcement_id')
      .notNull()
      .references(() => moduleAnnouncements.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_announcement_recipient_announcement_student').on(
      t.announcementId,
      t.studentId,
    ),
    index('idx_module_announcement_recipients_student').on(t.studentId),
  ],
);

export const moduleQueries = pgTable(
  'module_queries',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    isResolved: boolean('is_resolved').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_query_module_student').on(t.moduleId, t.studentId),
    index('idx_module_queries_course').on(t.courseId),
  ],
);

export const moduleQueryMessages = pgTable(
  'module_query_messages',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    queryId: integer('query_id')
      .notNull()
      .references(() => moduleQueries.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    body: text().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_module_query_messages_query').on(t.queryId)],
);

export const moduleAttendance = pgTable(
  'module_attendance',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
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
    uniqueIndex('uq_module_attendance_module_student').on(
      t.moduleId,
      t.studentId,
    ),
  ],
);

export const moduleProgress = pgTable(
  'module_progress',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    isCompleted: boolean('is_completed').default(false).notNull(),
    watchedSeconds: integer('watched_seconds').default(0).notNull(),
    lastWatchedAt: timestamp('last_watched_at'),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    uniqueIndex('uq_module_progress_student_module').on(
      t.studentId,
      t.moduleId,
    ),
    index('idx_module_progress_module').on(t.moduleId),
  ],
);

export const moduleOfferResponses = pgTable(
  'module_offer_responses',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moduleId: integer('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    choiceId: text('choice_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_module_offer_response').on(t.moduleId, t.studentId),
    index('idx_module_offer_responses_student').on(t.studentId),
  ],
);

export const courseModulesRelations = relations(
  courseModules,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [courseModules.courseId],
      references: [courses.id],
    }),
    bundle: one(moduleBundles, {
      fields: [courseModules.bundleId],
      references: [moduleBundles.id],
    }),
    notes: many(moduleNotes),
    resources: many(moduleResources),
    assignments: many(moduleAssignments),
    announcements: many(moduleAnnouncements),
    queries: many(moduleQueries),
    attendance: many(moduleAttendance),
    progress: many(moduleProgress),
  }),
);

export const moduleBundlesRelations = relations(
  moduleBundles,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [moduleBundles.courseId],
      references: [courses.id],
    }),
    modules: many(courseModules),
  }),
);

export const moduleNotesRelations = relations(moduleNotes, ({ one, many }) => ({
  module: one(courseModules, {
    fields: [moduleNotes.moduleId],
    references: [courseModules.id],
  }),
  recipients: many(moduleNoteRecipients),
}));

export const moduleNoteRecipientsRelations = relations(
  moduleNoteRecipients,
  ({ one }) => ({
    note: one(moduleNotes, {
      fields: [moduleNoteRecipients.noteId],
      references: [moduleNotes.id],
    }),
    student: one(user, {
      fields: [moduleNoteRecipients.studentId],
      references: [user.id],
    }),
  }),
);

export const moduleResourcesRelations = relations(
  moduleResources,
  ({ one, many }) => ({
    module: one(courseModules, {
      fields: [moduleResources.moduleId],
      references: [courseModules.id],
    }),
    recipients: many(moduleResourceRecipients),
  }),
);

export const moduleResourceRecipientsRelations = relations(
  moduleResourceRecipients,
  ({ one }) => ({
    resource: one(moduleResources, {
      fields: [moduleResourceRecipients.resourceId],
      references: [moduleResources.id],
    }),
    student: one(user, {
      fields: [moduleResourceRecipients.studentId],
      references: [user.id],
    }),
  }),
);

export const moduleAssignmentsRelations = relations(
  moduleAssignments,
  ({ one, many }) => ({
    module: one(courseModules, {
      fields: [moduleAssignments.moduleId],
      references: [courseModules.id],
    }),
    recipients: many(moduleAssignmentRecipients),
    submissions: many(moduleAssignmentSubmissions),
  }),
);

export const moduleAssignmentRecipientsRelations = relations(
  moduleAssignmentRecipients,
  ({ one }) => ({
    assignment: one(moduleAssignments, {
      fields: [moduleAssignmentRecipients.assignmentId],
      references: [moduleAssignments.id],
    }),
    student: one(user, {
      fields: [moduleAssignmentRecipients.studentId],
      references: [user.id],
    }),
  }),
);

export const moduleAssignmentSubmissionsRelations = relations(
  moduleAssignmentSubmissions,
  ({ one }) => ({
    assignment: one(moduleAssignments, {
      fields: [moduleAssignmentSubmissions.assignmentId],
      references: [moduleAssignments.id],
    }),
    student: one(user, {
      fields: [moduleAssignmentSubmissions.studentId],
      references: [user.id],
    }),
  }),
);

export const moduleAnnouncementsRelations = relations(
  moduleAnnouncements,
  ({ one, many }) => ({
    module: one(courseModules, {
      fields: [moduleAnnouncements.moduleId],
      references: [courseModules.id],
    }),
    recipients: many(moduleAnnouncementRecipients),
  }),
);

export const moduleAnnouncementRecipientsRelations = relations(
  moduleAnnouncementRecipients,
  ({ one }) => ({
    announcement: one(moduleAnnouncements, {
      fields: [moduleAnnouncementRecipients.announcementId],
      references: [moduleAnnouncements.id],
    }),
    student: one(user, {
      fields: [moduleAnnouncementRecipients.studentId],
      references: [user.id],
    }),
  }),
);

export const moduleQueriesRelations = relations(
  moduleQueries,
  ({ one, many }) => ({
    module: one(courseModules, {
      fields: [moduleQueries.moduleId],
      references: [courseModules.id],
    }),
    student: one(user, {
      fields: [moduleQueries.studentId],
      references: [user.id],
    }),
    messages: many(moduleQueryMessages),
  }),
);

export const moduleQueryMessagesRelations = relations(
  moduleQueryMessages,
  ({ one }) => ({
    query: one(moduleQueries, {
      fields: [moduleQueryMessages.queryId],
      references: [moduleQueries.id],
    }),
    author: one(user, {
      fields: [moduleQueryMessages.authorId],
      references: [user.id],
    }),
  }),
);

export const moduleAttendanceRelations = relations(
  moduleAttendance,
  ({ one }) => ({
    module: one(courseModules, {
      fields: [moduleAttendance.moduleId],
      references: [courseModules.id],
    }),
    student: one(user, {
      fields: [moduleAttendance.studentId],
      references: [user.id],
    }),
    markedBy: one(user, {
      fields: [moduleAttendance.markedById],
      references: [user.id],
    }),
  }),
);

export const moduleProgressRelations = relations(moduleProgress, ({ one }) => ({
  student: one(user, {
    fields: [moduleProgress.studentId],
    references: [user.id],
  }),
  module: one(courseModules, {
    fields: [moduleProgress.moduleId],
    references: [courseModules.id],
  }),
}));

export const moduleOfferResponsesRelations = relations(
  moduleOfferResponses,
  ({ one }) => ({
    module: one(courseModules, {
      fields: [moduleOfferResponses.moduleId],
      references: [courseModules.id],
    }),
    student: one(user, {
      fields: [moduleOfferResponses.studentId],
      references: [user.id],
    }),
  }),
);
