CREATE TYPE "public"."instructor_review_author_role" AS ENUM('admin', 'instructor');--> statement-breakpoint
CREATE TYPE "public"."instructor_review_event_kind" AS ENUM('message', 'submitted', 'approved', 'rejected', 'resubmitted');--> statement-breakpoint
CREATE TABLE "instructor_review_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "instructor_review_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"profile_id" integer NOT NULL,
	"author_id" text,
	"author_role" "instructor_review_author_role" NOT NULL,
	"kind" "instructor_review_event_kind" DEFAULT 'message' NOT NULL,
	"scope" text DEFAULT 'profile' NOT NULL,
	"message" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "date_of_birth" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "address_line" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "kyc_rejection_reason" text;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "kyc_status" text DEFAULT 'unsubmitted' NOT NULL;--> statement-breakpoint
ALTER TABLE "instructor_profiles" ADD COLUMN "kyc_verified_at" timestamp;--> statement-breakpoint
ALTER TABLE "instructor_review_events" ADD CONSTRAINT "instructor_review_events_profile_id_instructor_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."instructor_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_review_events" ADD CONSTRAINT "instructor_review_events_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_instructor_review_events_profile_created" ON "instructor_review_events" USING btree ("profile_id","created_at");