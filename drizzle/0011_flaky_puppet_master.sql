ALTER TABLE "quizzes" ADD COLUMN "section_id" integer;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "scope" "content_scope" DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "course_questions" ADD COLUMN "section_id" integer;--> statement-breakpoint
ALTER TABLE "course_questions" ADD COLUMN "scope" "content_scope" DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_questions" ADD CONSTRAINT "course_questions_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_quizzes_section" ON "quizzes" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "idx_course_questions_section" ON "course_questions" USING btree ("section_id");