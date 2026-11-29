ALTER TYPE "public"."notification_type" ADD VALUE 'class_started';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'class_rescheduled';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'assignment_graded';--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "target_tab" varchar(32);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "target_item_id" integer;