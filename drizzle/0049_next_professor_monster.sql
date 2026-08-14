ALTER TYPE "public"."instructor_document_type" ADD VALUE 'teaching' BEFORE 'certificates';--> statement-breakpoint
ALTER TYPE "public"."instructor_document_type" ADD VALUE 'resume' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."instructor_document_type" ADD VALUE 'portfolio' BEFORE 'other';--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "gender" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "current_occupation" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "current_organization" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "job_title" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "years_of_industry_experience" integer;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "website_url" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "teaching_category_ids" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "custom_categories" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "subjects" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "skills" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "teaching_levels" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "teaching_languages" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "certifications_summary" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "portfolio_links" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "has_taught_before" boolean;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "preferred_time_slots" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "time_commitment" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "has_computer" boolean;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "has_stable_internet" boolean;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "revenue_expectation" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "reference_number" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "additional_comments" text;