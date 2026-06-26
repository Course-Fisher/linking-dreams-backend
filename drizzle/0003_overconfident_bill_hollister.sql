ALTER TYPE "public"."notification_type" ADD VALUE 'course_unpublished' BEFORE 'transaction_initiated';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'course_completed' BEFORE 'transaction_initiated';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'instructor_application';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'instructor_approved';--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "active_organization_kind" text;