CREATE TYPE "public"."class_reminder_kind" AS ENUM('t_minus_60', 'start');--> statement-breakpoint
CREATE TYPE "public"."notification_target" AS ENUM('course', 'module', 'lesson', 'transaction', 'enrollment', 'certificate', 'assignment', 'forum_thread', 'qa_question', 'chat', 'profile');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'course_review_submitted' BEFORE 'course_completed';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'class_reminder';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'class_cancelled';--> statement-breakpoint
ALTER TYPE "public"."module_type" ADD VALUE 'payment';--> statement-breakpoint
ALTER TYPE "public"."module_type" ADD VALUE 'notification';--> statement-breakpoint
ALTER TYPE "public"."module_type" ADD VALUE 'ad';--> statement-breakpoint
CREATE TABLE "class_reminder_log" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "class_reminder_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"class_date" date NOT NULL,
	"kind" "class_reminder_kind" NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "target_type" "notification_target";--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "target_course_id" integer;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "cancelled_at" timestamp;--> statement-breakpoint
ALTER TABLE "class_reminder_log" ADD CONSTRAINT "class_reminder_log_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_class_reminder_course_date_kind" ON "class_reminder_log" USING btree ("course_id","class_date","kind");