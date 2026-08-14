ALTER TABLE "course_modules" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "course_modules" ALTER COLUMN "status" SET DEFAULT 'draft'::text;--> statement-breakpoint
DROP TYPE "public"."module_status";--> statement-breakpoint
CREATE TYPE "public"."module_status" AS ENUM('draft', 'scheduled', 'live', 'completed', 'cancelled');--> statement-breakpoint
ALTER TABLE "course_modules" ALTER COLUMN "status" SET DEFAULT 'draft'::"public"."module_status";--> statement-breakpoint
ALTER TABLE "course_modules" ALTER COLUMN "status" SET DATA TYPE "public"."module_status" USING "status"::"public"."module_status";--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "start_time" timestamp;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "end_time" timestamp;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "start_hour" time;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "end_hour" time;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "module_announcements" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "module_announcements" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "module_assignments" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "module_assignments" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "module_notes" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "module_notes" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "module_resources" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "module_resources" ADD COLUMN "is_admin_created" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "course_modules" DROP COLUMN "start_time";--> statement-breakpoint
ALTER TABLE "course_modules" DROP COLUMN "end_time";