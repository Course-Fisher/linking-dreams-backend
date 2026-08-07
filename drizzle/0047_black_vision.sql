ALTER TABLE "activity_logs" ADD COLUMN "course_id" integer;--> statement-breakpoint
ALTER TABLE "activity_logs" ADD COLUMN "is_security_event" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_logs" ADD COLUMN "before" jsonb;--> statement-breakpoint
ALTER TABLE "activity_logs" ADD COLUMN "after" jsonb;--> statement-breakpoint
ALTER TABLE "activity_logs" ADD COLUMN "changed_fields" text[];--> statement-breakpoint
CREATE INDEX "activity_logs_org_action_idx" ON "activity_logs" USING btree ("organization_id","action");--> statement-breakpoint
CREATE INDEX "activity_logs_entity_idx" ON "activity_logs" USING btree ("resource","entity_id");--> statement-breakpoint
CREATE INDEX "activity_logs_org_course_idx" ON "activity_logs" USING btree ("organization_id","course_id");