ALTER TYPE "public"."notification_type" ADD VALUE 'payout_released';--> statement-breakpoint
CREATE TABLE "crn_counters" (
	"course_id" integer PRIMARY KEY NOT NULL,
	"next_crn" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crn_counters" ADD CONSTRAINT "crn_counters_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_ledger_instructor_settlement_type" ON "ledger_entries" USING btree ("instructor_id","settlement_id","type");