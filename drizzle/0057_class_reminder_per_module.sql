DROP INDEX "uq_class_reminder_course_date_kind";--> statement-breakpoint
ALTER TABLE "class_reminder_log" ADD COLUMN "module_id" integer;--> statement-breakpoint
ALTER TABLE "class_reminder_log" ADD CONSTRAINT "class_reminder_log_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_class_reminder_module_kind" ON "class_reminder_log" USING btree ("module_id","kind");--> statement-breakpoint
CREATE INDEX "idx_class_reminder_course_date" ON "class_reminder_log" USING btree ("course_id","class_date");