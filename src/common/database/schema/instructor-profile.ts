import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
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
  headline: text(),
  bio: text(),
  qualifications: text(),
  expertiseAreas: text('expertise_areas'),
  socialLinks: text('social_links'),
  phoneNumber: text('phone_number'),
  profileImage: text('profile_image'),
  gender: text(),
  location: text(),

  currentOccupation: text('current_occupation'),
  currentOrganization: text('current_organization'),
  jobTitle: text('job_title'),
  yearsOfExperience: integer('years_of_experience'),
  yearsOfIndustryExperience: integer('years_of_industry_experience'),
  linkedinUrl: text('linkedin_url'),
  websiteUrl: text('website_url'),

  teachingCategoryIds: jsonb('teaching_category_ids')
    .$type<number[]>()
    .default([]),
  customCategories: text('custom_categories'),
  subjects: text(),
  skills: text(),
  teachingLevels: jsonb('teaching_levels').$type<string[]>().default([]),
  teachingLanguages: jsonb('teaching_languages').$type<string[]>().default([]),

  certificationsSummary: text('certifications_summary'),
  portfolioLinks: text('portfolio_links'),

  hasTaughtBefore: boolean('has_taught_before'),

  preferredTimeSlots: jsonb('preferred_time_slots')
    .$type<string[]>()
    .default([]),
  timeCommitment: text('time_commitment'),
  hasComputer: boolean('has_computer'),
  hasStableInternet: boolean('has_stable_internet'),
  revenueExpectation: text('revenue_expectation'),
  referenceNumber: text('reference_number'),
  additionalComments: text('additional_comments'),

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
