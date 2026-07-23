CREATE TABLE "transaction_bundles" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transaction_bundles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"transaction_id" integer NOT NULL,
	"bundle_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_bundles" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "module_bundles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"course_id" integer NOT NULL,
	"title" varchar(255),
	"price" numeric(10, 2) NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_modules" ADD COLUMN "bundle_id" integer;--> statement-breakpoint
ALTER TABLE "transaction_bundles" ADD CONSTRAINT "transaction_bundles_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_bundles" ADD CONSTRAINT "transaction_bundles_bundle_id_module_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."module_bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_bundles" ADD CONSTRAINT "module_bundles_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_transaction_bundle" ON "transaction_bundles" USING btree ("transaction_id","bundle_id");--> statement-breakpoint
CREATE INDEX "idx_module_bundles_course" ON "module_bundles" USING btree ("course_id");--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_bundle_id_module_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."module_bundles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_course_modules_bundle" ON "course_modules" USING btree ("bundle_id");