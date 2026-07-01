import { relations } from 'drizzle-orm';
import {
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { organization } from './organization';

export const instructorProfiles = pgTable('instructor_profiles', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  userId: text('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id')
    .unique()
    .references(() => organization.id),
  bio: text(),
  qualifications: text(),
  expertiseAreas: text('expertise_areas'),
  yearsOfExperience: integer('years_of_experience'),
  socialLinks: text('social_links'),
  phoneNumber: text('phone_number'),
  profileImage: text('profile_image'),
  verificationStatus: text('verification_status').default('pending').notNull(),
  rejectionReason: text('rejection_reason'),
  splitPercentage: numeric('split_percentage', { precision: 5, scale: 2 }),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const instructorDocumentGroups = pgTable('instructor_document_groups', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  profileId: integer('profile_id')
    .notNull()
    .references(() => instructorProfiles.id, { onDelete: 'cascade' }),
  name: varchar({ length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const instructorDocumentFiles = pgTable('instructor_document_files', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  groupId: integer('group_id')
    .notNull()
    .references(() => instructorDocumentGroups.id, { onDelete: 'cascade' }),
  url: text().notNull(),
  cloudinaryPublicId: text('cloudinary_public_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const instructorProfilesRelations = relations(
  instructorProfiles,
  ({ one, many }) => ({
    user: one(user, {
      fields: [instructorProfiles.userId],
      references: [user.id],
    }),
    organization: one(organization, {
      fields: [instructorProfiles.organizationId],
      references: [organization.id],
    }),
    documentGroups: many(instructorDocumentGroups),
  }),
);

export const instructorDocumentGroupsRelations = relations(
  instructorDocumentGroups,
  ({ one, many }) => ({
    profile: one(instructorProfiles, {
      fields: [instructorDocumentGroups.profileId],
      references: [instructorProfiles.id],
    }),
    files: many(instructorDocumentFiles),
  }),
);

export const instructorDocumentFilesRelations = relations(
  instructorDocumentFiles,
  ({ one }) => ({
    group: one(instructorDocumentGroups, {
      fields: [instructorDocumentFiles.groupId],
      references: [instructorDocumentGroups.id],
    }),
  }),
);
