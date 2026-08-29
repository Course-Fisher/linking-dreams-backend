ALTER TABLE "instructor_profiles" DROP CONSTRAINT "instructor_profiles_organization_id_unique";--> statement-breakpoint
ALTER TABLE "instructor_profiles" DROP CONSTRAINT "instructor_profiles_organization_id_organization_id_fk";
--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "kind" SET DEFAULT 'platform';--> statement-breakpoint
ALTER TABLE "instructor_profiles" DROP COLUMN "organization_id";