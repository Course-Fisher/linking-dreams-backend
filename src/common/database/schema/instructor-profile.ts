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

  legalName: text('legal_name'),
  dateOfBirth: text('date_of_birth'),
  addressLine: text('address_line'),
  city: text(),
  state: text(),
  postalCode: text('postal_code'),
  country: text(),
  kycStatus: text('kyc_status').default('unsubmitted').notNull(),
  kycVerifiedAt: timestamp('kyc_verified_at'),

  verificationStatus: text('verification_status').default('pending').notNull(),
  onboardingStep: integer('onboarding_step').default(0).notNull(),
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
