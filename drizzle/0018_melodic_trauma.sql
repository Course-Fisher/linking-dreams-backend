CREATE TABLE "announcement_recipients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "announcement_recipients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"announcement_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resource_recipients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "resource_recipients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"resource_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "announcement_recipients" ADD CONSTRAINT "announcement_recipients_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_recipients" ADD CONSTRAINT "announcement_recipients_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_recipients" ADD CONSTRAINT "resource_recipients_resource_id_course_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."course_resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_recipients" ADD CONSTRAINT "resource_recipients_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_announcement_recipient_announcement_student" ON "announcement_recipients" USING btree ("announcement_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_announcement_recipients_student" ON "announcement_recipients" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_resource_recipient_resource_student" ON "resource_recipients" USING btree ("resource_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_resource_recipients_student" ON "resource_recipients" USING btree ("student_id");--> statement-breakpoint
INSERT INTO "resource_recipients" ("resource_id", "student_id")
SELECT "id", "student_id" FROM "course_resources"
WHERE "scope" = 'student' AND "student_id" IS NOT NULL
ON CONFLICT ("resource_id", "student_id") DO NOTHING;--> statement-breakpoint
INSERT INTO "announcement_recipients" ("announcement_id", "student_id")
SELECT "id", "student_id" FROM "announcements"
WHERE "scope" = 'student' AND "student_id" IS NOT NULL
ON CONFLICT ("announcement_id", "student_id") DO NOTHING;