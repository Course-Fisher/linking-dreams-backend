ALTER TYPE "public"."course_status" ADD VALUE 'rejected';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'course_rejected' BEFORE 'course_completed';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'course_review_reply' BEFORE 'course_completed';