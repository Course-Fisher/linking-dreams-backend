CREATE TYPE "public"."ledger_direction" AS ENUM('credit', 'debit');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_type" AS ENUM('sale', 'refund', 'payout', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."ledger_source_type" AS ENUM('transaction', 'enrollment', 'module_enrollment', 'refund_request', 'settlement', 'manual');--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ledger_entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"instructor_id" text NOT NULL,
	"type" "ledger_entry_type" NOT NULL,
	"direction" "ledger_direction" NOT NULL,
	"gross_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"split_percentage" numeric(5, 2) DEFAULT '0' NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"course_id" integer,
	"module_id" integer,
	"student_id" text,
	"transaction_id" integer,
	"source_type" "ledger_source_type" NOT NULL,
	"source_id" text NOT NULL,
	"settlement_id" integer,
	"created_by_id" text,
	"note" text,
	"occurred_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_instructor_id_user_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_settlement_id_settlements_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_ledger_source" ON "ledger_entries" USING btree ("source_type","source_id","type");--> statement-breakpoint
CREATE INDEX "idx_ledger_instructor_occurred" ON "ledger_entries" USING btree ("instructor_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_ledger_settlement" ON "ledger_entries" USING btree ("settlement_id");--> statement-breakpoint
CREATE INDEX "idx_ledger_unsettled" ON "ledger_entries" USING btree ("instructor_id","settlement_id");