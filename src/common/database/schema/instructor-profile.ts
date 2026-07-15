import { relations } from 'drizzle-orm';
import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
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
  headline: text(),
  bio: text(),
  qualifications: text(),
  expertiseAreas: text('expertise_areas'),
  yearsOfExperience: integer('years_of_experience'),
  socialLinks: text('social_links'),
  phoneNumber: text('phone_number'),
  profileImage: text('profile_image'),
  verificationStatus: text('verification_status').default('pending').notNull(),
  onboardingStep: integer('onboarding_step').default(0).notNull(),
  rejectionReason: text('rejection_reason'),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const instructorProfilesRelations = relations(
  instructorProfiles,
  ({ one }) => ({
    user: one(user, {
      fields: [instructorProfiles.userId],
      references: [user.id],
    }),
    organization: one(organization, {
      fields: [instructorProfiles.organizationId],
      references: [organization.id],
    }),
  }),
);
