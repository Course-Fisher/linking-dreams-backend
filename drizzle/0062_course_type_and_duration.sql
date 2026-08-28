CREATE TYPE "public"."course_duration_unit" AS ENUM('days', 'weeks', 'months');--> statement-breakpoint
ALTER TYPE "public"."course_type" ADD VALUE 'blended';--> statement-breakpoint
ALTER TYPE "public"."course_type" ADD VALUE 'video';--> statement-breakpoint
ALTER TYPE "public"."course_type" ADD VALUE 'physical';--> statement-breakpoint
ALTER TABLE "app_settings" ALTER COLUMN "site_name" SET DEFAULT 'Coursefisher';--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "duration_value" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "duration_unit" "course_duration_unit";