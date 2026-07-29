CREATE TYPE "public"."module_type" AS ENUM('regular', 'offer');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'offer_responded';--> statement-breakpoint
CREATE TABLE "module_offer_responses" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_offer_responses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"module_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"student_id" text NOT NULL,
	"choice_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "type" "module_type" DEFAULT 'regular' NOT NULL;--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "offer_data" jsonb;--> statement-breakpoint
ALTER TABLE "module_offer_responses" ADD CONSTRAINT "module_offer_responses_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_offer_responses" ADD CONSTRAINT "module_offer_responses_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_offer_responses" ADD CONSTRAINT "module_offer_responses_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_module_offer_response" ON "module_offer_responses" USING btree ("module_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_module_offer_responses_student" ON "module_offer_responses" USING btree ("student_id");