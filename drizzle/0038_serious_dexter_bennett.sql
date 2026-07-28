CREATE TABLE "member_scope" (
	"id" text PRIMARY KEY NOT NULL,
	"member_id" text NOT NULL,
	"resource" text NOT NULL,
	"scope_type" text NOT NULL,
	"category_id" integer,
	"course_id" integer,
	"instructor_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "designation" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "department" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "line_manager_id" text;--> statement-breakpoint
ALTER TABLE "member_scope" ADD CONSTRAINT "member_scope_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_scope" ADD CONSTRAINT "member_scope_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_scope" ADD CONSTRAINT "member_scope_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_scope" ADD CONSTRAINT "member_scope_instructor_id_user_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memberScope_memberId_idx" ON "member_scope" USING btree ("member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_member_scope_category" ON "member_scope" USING btree ("member_id","resource","category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_member_scope_course" ON "member_scope" USING btree ("member_id","resource","course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_member_scope_instructor" ON "member_scope" USING btree ("member_id","resource","instructor_id");--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_line_manager_fk" FOREIGN KEY ("line_manager_id") REFERENCES "public"."member"("id") ON DELETE set null ON UPDATE no action;