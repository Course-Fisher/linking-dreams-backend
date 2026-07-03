CREATE TYPE "public"."course_status" AS ENUM('draft', 'pending', 'reviewed');--> statement-breakpoint
CREATE TYPE "public"."course_review_event_status" AS ENUM('pending', 'accepted', 'countered', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."course_review_author_role" AS ENUM('admin', 'instructor');--> statement-breakpoint
CREATE TABLE "course_review_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "course_review_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"author_role" "course_review_author_role" NOT NULL,
	"message" text,
	"percentage" numeric(5, 2),
	"status" "course_review_event_status",
	"responded_by_id" text,
	"responded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "status" "course_status" DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "split_percentage" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "course_review_events" ADD CONSTRAINT "course_review_events_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_review_events" ADD CONSTRAINT "course_review_events_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_review_events" ADD CONSTRAINT "course_review_events_responded_by_id_user_id_fk" FOREIGN KEY ("responded_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_course_review_events_course_created" ON "course_review_events" USING btree ("course_id","created_at");