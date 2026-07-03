CREATE TYPE "public"."resource_scope" AS ENUM('course', 'section', 'student');--> statement-breakpoint
CREATE TYPE "public"."resource_type" AS ENUM('text', 'image', 'video', 'pdf', 'link', 'assignment');--> statement-breakpoint
CREATE TYPE "public"."document_owner_type" AS ENUM('resource', 'submission', 'instructor_profile', 'performance_record');--> statement-breakpoint
CREATE TYPE "public"."performance_category" AS ENUM('presentation', 'participation', 'overall');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('submitted', 'graded');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'student_checked_in';--> statement-breakpoint
CREATE TABLE "documents" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "documents_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"owner_type" "document_owner_type" NOT NULL,
	"owner_id" integer NOT NULL,
	"name" varchar(255),
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "performance_records" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "performance_records_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"student_id" text NOT NULL,
	"course_id" integer NOT NULL,
	"category" "performance_category" NOT NULL,
	"title" varchar(255) NOT NULL,
	"score" numeric(6, 2),
	"max_score" numeric(6, 2),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"recorded_by_id" text NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resource_submissions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "resource_submissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"resource_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"document_id" integer,
	"status" "submission_status" DEFAULT 'submitted' NOT NULL,
	"score" numeric(6, 2),
	"graded_at" timestamp,
	"graded_by_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"submitted_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_resources" ALTER COLUMN "url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "course_resources" ADD COLUMN "section_id" integer;--> statement-breakpoint
ALTER TABLE "course_resources" ADD COLUMN "student_id" text;--> statement-breakpoint
ALTER TABLE "course_resources" ADD COLUMN "scope" "resource_scope" DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "course_resources" ADD COLUMN "type" "resource_type" DEFAULT 'link' NOT NULL;--> statement-breakpoint
ALTER TABLE "course_resources" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "crn" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "performance_records" ADD CONSTRAINT "performance_records_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance_records" ADD CONSTRAINT "performance_records_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance_records" ADD CONSTRAINT "performance_records_recorded_by_id_user_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_submissions" ADD CONSTRAINT "resource_submissions_resource_id_course_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."course_resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_submissions" ADD CONSTRAINT "resource_submissions_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_submissions" ADD CONSTRAINT "resource_submissions_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_submissions" ADD CONSTRAINT "resource_submissions_graded_by_id_user_id_fk" FOREIGN KEY ("graded_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_documents_owner" ON "documents" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_submission_resource_student" ON "resource_submissions" USING btree ("resource_id","student_id");--> statement-breakpoint
ALTER TABLE "course_resources" ADD CONSTRAINT "course_resources_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_resources" ADD CONSTRAINT "course_resources_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_course_resources_section" ON "course_resources" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "idx_course_resources_student" ON "course_resources" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_enrollment_course_crn" ON "enrollments" USING btree ("course_id","crn");