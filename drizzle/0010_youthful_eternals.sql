ALTER TABLE "class_sessions" ADD COLUMN "section_id" integer;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD COLUMN "scope" "content_scope" DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_class_sessions_section" ON "class_sessions" USING btree ("section_id");