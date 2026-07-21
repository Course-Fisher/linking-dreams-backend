CREATE TYPE "public"."module_content_scope" AS ENUM('module', 'student');--> statement-breakpoint
CREATE TYPE "public"."module_status" AS ENUM('draft', 'scheduled', 'live', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."module_submission_status" AS ENUM('submitted', 'graded');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_published';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_assignment';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_assignment_submitted';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_note';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_resource';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_announcement';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'module_query';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'module_resource';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'module_assignment';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'module_note';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'module_announcement';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'module_query_message';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'module_assignment_submission';--> statement-breakpoint
CREATE TABLE "module_enrollments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_enrollments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"student_id" text NOT NULL,
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"status" "enrollment_status" DEFAULT 'active' NOT NULL,
	"price_paid" numeric(10, 2),
	"enrolled_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "transaction_modules" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transaction_modules_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"transaction_id" integer NOT NULL,
	"module_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_modules" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "course_modules_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"order" integer DEFAULT 0 NOT NULL,
	"join_class_url" text,
	"recorded_class_url" text,
	"start_time" timestamp,
	"end_time" timestamp,
	"is_published" boolean DEFAULT false NOT NULL,
	"status" "module_status" DEFAULT 'draft' NOT NULL,
	"price" numeric(10, 2),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_announcement_recipients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_announcement_recipients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"announcement_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_announcements" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_announcements_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"scope" "module_content_scope" DEFAULT 'module' NOT NULL,
	"title" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"url" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_assignment_recipients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_assignment_recipients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"assignment_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_assignment_submissions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_assignment_submissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"assignment_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"document_id" integer,
	"status" "module_submission_status" DEFAULT 'submitted' NOT NULL,
	"score" numeric(6, 2),
	"graded_at" timestamp,
	"graded_by_id" text,
	"submitted_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_assignments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_assignments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"due_at" timestamp,
	"max_score" integer,
	"order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_attendance" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_attendance_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"status" "attendance_status" DEFAULT 'absent' NOT NULL,
	"marked_by_id" text,
	"marked_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_note_recipients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_note_recipients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"note_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_notes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_notes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"scope" "module_content_scope" DEFAULT 'module' NOT NULL,
	"title" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_progress" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_progress_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"student_id" text NOT NULL,
	"module_id" integer NOT NULL,
	"is_completed" boolean DEFAULT false NOT NULL,
	"watched_seconds" integer DEFAULT 0 NOT NULL,
	"last_watched_at" timestamp,
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "module_queries" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_queries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"is_resolved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_query_messages" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_query_messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"query_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_resource_recipients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_resource_recipients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"resource_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_resources" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_resources_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"scope" "module_content_scope" DEFAULT 'module' NOT NULL,
	"type" "resource_type" DEFAULT 'link' NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"url" text,
	"order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "section_enrollments" CASCADE;--> statement-breakpoint
DROP TABLE "transaction_sections" CASCADE;--> statement-breakpoint
ALTER TABLE "module_enrollments" ADD CONSTRAINT "module_enrollments_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_enrollments" ADD CONSTRAINT "module_enrollments_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_enrollments" ADD CONSTRAINT "module_enrollments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_modules" ADD CONSTRAINT "transaction_modules_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_modules" ADD CONSTRAINT "transaction_modules_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_announcement_recipients" ADD CONSTRAINT "module_announcement_recipients_announcement_id_module_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."module_announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_announcement_recipients" ADD CONSTRAINT "module_announcement_recipients_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_announcements" ADD CONSTRAINT "module_announcements_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_announcements" ADD CONSTRAINT "module_announcements_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignment_recipients" ADD CONSTRAINT "module_assignment_recipients_assignment_id_module_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."module_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignment_recipients" ADD CONSTRAINT "module_assignment_recipients_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignment_submissions" ADD CONSTRAINT "module_assignment_submissions_assignment_id_module_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."module_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignment_submissions" ADD CONSTRAINT "module_assignment_submissions_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignment_submissions" ADD CONSTRAINT "module_assignment_submissions_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignment_submissions" ADD CONSTRAINT "module_assignment_submissions_graded_by_id_user_id_fk" FOREIGN KEY ("graded_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignments" ADD CONSTRAINT "module_assignments_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_assignments" ADD CONSTRAINT "module_assignments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_attendance" ADD CONSTRAINT "module_attendance_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_attendance" ADD CONSTRAINT "module_attendance_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_attendance" ADD CONSTRAINT "module_attendance_marked_by_id_user_id_fk" FOREIGN KEY ("marked_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_note_recipients" ADD CONSTRAINT "module_note_recipients_note_id_module_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."module_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_note_recipients" ADD CONSTRAINT "module_note_recipients_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_notes" ADD CONSTRAINT "module_notes_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_notes" ADD CONSTRAINT "module_notes_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_progress" ADD CONSTRAINT "module_progress_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_progress" ADD CONSTRAINT "module_progress_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_queries" ADD CONSTRAINT "module_queries_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_queries" ADD CONSTRAINT "module_queries_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_queries" ADD CONSTRAINT "module_queries_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_query_messages" ADD CONSTRAINT "module_query_messages_query_id_module_queries_id_fk" FOREIGN KEY ("query_id") REFERENCES "public"."module_queries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_query_messages" ADD CONSTRAINT "module_query_messages_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resource_recipients" ADD CONSTRAINT "module_resource_recipients_resource_id_module_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."module_resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resource_recipients" ADD CONSTRAINT "module_resource_recipients_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resources" ADD CONSTRAINT "module_resources_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resources" ADD CONSTRAINT "module_resources_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_enrollment_student_module" ON "module_enrollments" USING btree ("student_id","module_id");--> statement-breakpoint
CREATE INDEX "idx_module_enrollments_course" ON "module_enrollments" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_transaction_module" ON "transaction_modules" USING btree ("transaction_id","module_id");--> statement-breakpoint
CREATE INDEX "idx_course_modules_course" ON "course_modules" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_announcement_recipient_announcement_student" ON "module_announcement_recipients" USING btree ("announcement_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_announcement_recipients_student" ON "module_announcement_recipients" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_module_announcements_module" ON "module_announcements" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "idx_module_announcements_course" ON "module_announcements" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_assignment_recipient_assignment_student" ON "module_assignment_recipients" USING btree ("assignment_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_assignment_recipients_student" ON "module_assignment_recipients" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_submission_assignment_student" ON "module_assignment_submissions" USING btree ("assignment_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_assignments_module" ON "module_assignments" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "idx_module_assignments_course" ON "module_assignments" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_attendance_module_student" ON "module_attendance" USING btree ("module_id","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_note_recipient_note_student" ON "module_note_recipients" USING btree ("note_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_note_recipients_student" ON "module_note_recipients" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_module_notes_module" ON "module_notes" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "idx_module_notes_course" ON "module_notes" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_progress_student_module" ON "module_progress" USING btree ("student_id","module_id");--> statement-breakpoint
CREATE INDEX "idx_module_progress_module" ON "module_progress" USING btree ("module_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_query_module_student" ON "module_queries" USING btree ("module_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_queries_course" ON "module_queries" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "idx_module_query_messages_query" ON "module_query_messages" USING btree ("query_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_resource_recipient_resource_student" ON "module_resource_recipients" USING btree ("resource_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_resource_recipients_student" ON "module_resource_recipients" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_module_resources_module" ON "module_resources" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "idx_module_resources_course" ON "module_resources" USING btree ("course_id");