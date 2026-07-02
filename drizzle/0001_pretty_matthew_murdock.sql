CREATE TYPE "public"."enrollment_access_type" AS ENUM('free', 'full');--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "access_type" "enrollment_access_type" DEFAULT 'full' NOT NULL;