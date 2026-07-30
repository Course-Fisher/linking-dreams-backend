CREATE TYPE "public"."forum_report_status" AS ENUM('open', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."forum_report_target" AS ENUM('thread', 'post');--> statement-breakpoint
CREATE TYPE "public"."forum_thread_type" AS ENUM('question', 'discussion', 'announcement');--> statement-breakpoint
CREATE TYPE "public"."forum_vote_target" AS ENUM('thread', 'post');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'forum_thread';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'forum_reply';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'forum_reported';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'forum_moderated';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'forum_thread';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'forum_post';--> statement-breakpoint
ALTER TYPE "public"."document_owner_type" ADD VALUE 'chat_message';--> statement-breakpoint
CREATE TABLE "forum_posts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "forum_posts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"thread_id" integer NOT NULL,
	"parent_id" integer,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"depth" integer DEFAULT 0 NOT NULL,
	"is_answer" boolean DEFAULT false NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"hidden_by_id" text,
	"hidden_at" timestamp,
	"hidden_reason" varchar(255),
	"upvote_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "forum_reports" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "forum_reports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"target_type" "forum_report_target" NOT NULL,
	"target_id" integer NOT NULL,
	"reporter_id" text NOT NULL,
	"reason" varchar(64) NOT NULL,
	"details" text,
	"status" "forum_report_status" DEFAULT 'open' NOT NULL,
	"resolved_by_id" text,
	"resolved_at" timestamp,
	"resolution_note" varchar(255),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "forum_threads" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "forum_threads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"scope" "content_scope" DEFAULT 'course' NOT NULL,
	"section_id" integer,
	"lesson_id" integer,
	"author_id" text NOT NULL,
	"type" "forum_thread_type" DEFAULT 'discussion' NOT NULL,
	"title" varchar(255) NOT NULL,
	"body" text NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"is_locked" boolean DEFAULT false NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"hidden_by_id" text,
	"hidden_at" timestamp,
	"hidden_reason" varchar(255),
	"upvote_count" integer DEFAULT 0 NOT NULL,
	"reply_count" integer DEFAULT 0 NOT NULL,
	"last_activity_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "forum_votes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "forum_votes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"target_type" "forum_vote_target" NOT NULL,
	"target_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_chat_messages" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "course_chat_messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"parent_id" integer,
	"body" text NOT NULL,
	"is_edited" boolean DEFAULT false NOT NULL,
	"edited_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_chat_reads" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "course_chat_reads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"last_read_message_id" integer,
	"last_read_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "forum_posts" ADD CONSTRAINT "forum_posts_thread_id_forum_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."forum_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_posts" ADD CONSTRAINT "forum_posts_parent_id_forum_posts_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."forum_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_posts" ADD CONSTRAINT "forum_posts_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_posts" ADD CONSTRAINT "forum_posts_hidden_by_id_user_id_fk" FOREIGN KEY ("hidden_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_reports" ADD CONSTRAINT "forum_reports_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_reports" ADD CONSTRAINT "forum_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_reports" ADD CONSTRAINT "forum_reports_resolved_by_id_user_id_fk" FOREIGN KEY ("resolved_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_threads" ADD CONSTRAINT "forum_threads_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_threads" ADD CONSTRAINT "forum_threads_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_threads" ADD CONSTRAINT "forum_threads_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_threads" ADD CONSTRAINT "forum_threads_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_threads" ADD CONSTRAINT "forum_threads_hidden_by_id_user_id_fk" FOREIGN KEY ("hidden_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "forum_votes" ADD CONSTRAINT "forum_votes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_chat_messages" ADD CONSTRAINT "course_chat_messages_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_chat_messages" ADD CONSTRAINT "course_chat_messages_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_chat_messages" ADD CONSTRAINT "course_chat_messages_parent_id_course_chat_messages_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."course_chat_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_chat_reads" ADD CONSTRAINT "course_chat_reads_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_chat_reads" ADD CONSTRAINT "course_chat_reads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_chat_reads" ADD CONSTRAINT "course_chat_reads_last_read_message_id_course_chat_messages_id_fk" FOREIGN KEY ("last_read_message_id") REFERENCES "public"."course_chat_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_forum_posts_thread_created" ON "forum_posts" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_forum_posts_parent" ON "forum_posts" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_forum_posts_author" ON "forum_posts" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "idx_forum_reports_course_status" ON "forum_reports" USING btree ("course_id","status");--> statement-breakpoint
CREATE INDEX "idx_forum_reports_target" ON "forum_reports" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_forum_report_target_reporter" ON "forum_reports" USING btree ("target_type","target_id","reporter_id");--> statement-breakpoint
CREATE INDEX "idx_forum_threads_course_activity" ON "forum_threads" USING btree ("course_id","last_activity_at");--> statement-breakpoint
CREATE INDEX "idx_forum_threads_course_hidden" ON "forum_threads" USING btree ("course_id","is_hidden");--> statement-breakpoint
CREATE INDEX "idx_forum_threads_section" ON "forum_threads" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "idx_forum_threads_lesson" ON "forum_threads" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "idx_forum_threads_author" ON "forum_threads" USING btree ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_forum_vote_target_user" ON "forum_votes" USING btree ("target_type","target_id","user_id");--> statement-breakpoint
CREATE INDEX "idx_forum_votes_user_target" ON "forum_votes" USING btree ("user_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_course_chat_messages_course_id" ON "course_chat_messages" USING btree ("course_id","id");--> statement-breakpoint
CREATE INDEX "idx_course_chat_messages_parent" ON "course_chat_messages" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_course_chat_messages_author" ON "course_chat_messages" USING btree ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_course_chat_read_course_user" ON "course_chat_reads" USING btree ("course_id","user_id");--> statement-breakpoint
CREATE INDEX "idx_course_chat_reads_user" ON "course_chat_reads" USING btree ("user_id");