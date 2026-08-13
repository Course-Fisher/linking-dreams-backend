import {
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
import { assignments, courses, courseResources } from './courses';
import { instructorProfiles } from './instructor-profile';

export const documentOwnerTypeEnum = pgEnum('document_owner_type', [
  'resource',
  'assignment',
  'submission',
  'instructor_profile',
  'performance_record',
  'module_resource',
  'module_assignment',
  'module_note',
  'module_announcement',
  'module_query_message',
  'module_assignment_submission',
  'question',
  'answer',
  'forum_thread',
  'forum_post',
  'chat_message',
]);

export interface DocumentFile {
  id: string;
  name?: string | null;
  url: string;
  cloudinaryPublicId: string | null;
  resourceType?: 'image' | 'video' | 'raw' | null;
  mimeType?: string | null;
  size?: number | null;
}

export const documents = pgTable(
  'documents',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ownerType: documentOwnerTypeEnum('owner_type').notNull(),
    ownerId: integer('owner_id').notNull(),
    name: varchar({ length: 255 }),
    files: jsonb('files').$type<DocumentFile[]>().notNull().default([]),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_documents_owner').on(t.ownerType, t.ownerId)],
);

export const instructorDocumentTypeEnum = pgEnum('instructor_document_type', [
  'personal',
  'academics',
  'experience',
  'teaching',
  'certificates',
  'awards',
  'resume',
  'portfolio',
  'other',
]);

export const instructorDocuments = pgTable(
  'instructor_documents',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => instructorProfiles.id, { onDelete: 'cascade' }),
    documentType: instructorDocumentTypeEnum('document_type')
      .notNull()
      .default('other'),
    name: varchar({ length: 255 }).notNull(),
    files: jsonb('files').$type<DocumentFile[]>().notNull().default([]),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_instructor_documents_profile').on(t.profileId)],
);

export const submissionStatusEnum = pgEnum('submission_status', [
  'submitted',
  'graded',
]);

export const resourceSubmissions = pgTable(
  'resource_submissions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    resourceId: integer('resource_id')
      .notNull()
      .references(() => courseResources.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    documentId: integer('document_id').references(() => documents.id, {
      onDelete: 'set null',
    }),
    status: submissionStatusEnum('status').notNull().default('submitted'),
    score: numeric({ precision: 6, scale: 2 }),
    gradedAt: timestamp('graded_at'),
    gradedById: text('graded_by_id').references(() => user.id),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_submission_resource_student').on(t.resourceId, t.studentId),
  ],
);

export const assignmentSubmissions = pgTable(
  'assignment_submissions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    assignmentId: integer('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    documentId: integer('document_id').references(() => documents.id, {
      onDelete: 'set null',
    }),
    status: submissionStatusEnum('status').notNull().default('submitted'),
    score: numeric({ precision: 6, scale: 2 }),
    gradedAt: timestamp('graded_at'),
    gradedById: text('graded_by_id').references(() => user.id),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_assignment_submission_assignment_student').on(
      t.assignmentId,
      t.studentId,
    ),
  ],
);

export const performanceCategoryEnum = pgEnum('performance_category', [
  'presentation',
  'participation',
  'overall',
]);

export const performanceRecords = pgTable('performance_records', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  studentId: text('student_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  courseId: integer('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' }),
  category: performanceCategoryEnum('category').notNull(),
  title: varchar({ length: 255 }).notNull(),
  score: numeric({ precision: 6, scale: 2 }),
  maxScore: numeric('max_score', { precision: 6, scale: 2 }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
  recordedById: text('recorded_by_id')
    .notNull()
    .references(() => user.id),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});
