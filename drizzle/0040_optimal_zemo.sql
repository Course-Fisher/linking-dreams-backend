CREATE TABLE "role_scope" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"role" text NOT NULL,
	"resource" text NOT NULL,
	"scope_type" text NOT NULL,
	"category_id" integer,
	"course_id" integer,
	"instructor_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "member_scope" CASCADE;--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_instructor_id_user_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "roleScope_org_role_idx" ON "role_scope" USING btree ("organization_id","role");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_scope_category" ON "role_scope" USING btree ("organization_id","role","resource","category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_scope_course" ON "role_scope" USING btree ("organization_id","role","resource","course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_scope_instructor" ON "role_scope" USING btree ("organization_id","role","resource","instructor_id");--> statement-breakpoint
ALTER TABLE "invitation" DROP COLUMN "designation";--> statement-breakpoint
ALTER TABLE "invitation" DROP COLUMN "department";--> statement-breakpoint
ALTER TABLE "invitation" DROP COLUMN "line_manager_id";--> statement-breakpoint
ALTER TABLE "invitation" DROP COLUMN "scopes";