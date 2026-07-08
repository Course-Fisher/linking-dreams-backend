CREATE TYPE "public"."content_scope" AS ENUM('course', 'section');--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "section_id" integer;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "scope" "content_scope" DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_announcements_section" ON "announcements" USING btree ("section_id");