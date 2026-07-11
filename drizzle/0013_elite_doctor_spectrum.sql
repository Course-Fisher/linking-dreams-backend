ALTER TYPE "public"."content_scope" ADD VALUE 'lesson';--> statement-breakpoint
ALTER TYPE "public"."content_scope" ADD VALUE 'student';--> statement-breakpoint
ALTER TYPE "public"."resource_scope" ADD VALUE 'lesson' BEFORE 'student';--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "what_you_will_learn" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "what_you_will_learn" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "requirements" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "requirements" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "lesson_id" integer;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "student_id" text;--> statement-breakpoint
ALTER TABLE "course_resources" ADD COLUMN "lesson_id" integer;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_resources" ADD CONSTRAINT "course_resources_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_announcements_lesson" ON "announcements" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "idx_announcements_student" ON "announcements" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_course_resources_lesson" ON "course_resources" USING btree ("lesson_id");