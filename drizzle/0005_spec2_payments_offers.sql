ALTER TYPE "public"."notification_type" ADD VALUE 'transaction_rejected' BEFORE 'welcome';--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "default_location" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "default_reporting_time" text;--> statement-breakpoint
ALTER TABLE "refund_requests" ADD COLUMN "proof_image" text;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "location_name" text;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "reporting_time" text;