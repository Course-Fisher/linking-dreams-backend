CREATE TABLE "activity_logs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "activity_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"organization_id" text NOT NULL,
	"actor_id" text,
	"actor_name" varchar(255),
	"actor_email" varchar(255),
	"actor_role" varchar(255),
	"resource" varchar(64) NOT NULL,
	"action" varchar(32) NOT NULL,
	"entity_id" varchar(128),
	"method" varchar(10) NOT NULL,
	"path" text NOT NULL,
	"status_code" integer,
	"ip_address" varchar(64),
	"user_agent" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_logs_org_created_idx" ON "activity_logs" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "activity_logs_org_actor_idx" ON "activity_logs" USING btree ("organization_id","actor_id");--> statement-breakpoint
CREATE INDEX "activity_logs_org_resource_idx" ON "activity_logs" USING btree ("organization_id","resource");