CREATE TABLE "certificate_templates" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "certificate_templates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"title" varchar(255) DEFAULT 'Certificate of Completion' NOT NULL,
	"body" text DEFAULT 'This is to certify that {studentName} has successfully completed the course {courseName}.' NOT NULL,
	"signature_name" varchar(255),
	"signature_title" varchar(255),
	"signature_image_url" text,
	"signature_image_public_id" text,
	"logo_image_url" text,
	"logo_image_public_id" text,
	"accent_color" varchar(32) DEFAULT '#4f46e5' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_templates_course_id_unique" UNIQUE("course_id")
);
--> statement-breakpoint
ALTER TABLE "certificate_templates" ADD CONSTRAINT "certificate_templates_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;