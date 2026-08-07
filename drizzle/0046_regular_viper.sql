ALTER TABLE "role_scope" DROP CONSTRAINT "role_scope_category_id_categories_id_fk";
--> statement-breakpoint
ALTER TABLE "role_scope" DROP CONSTRAINT "role_scope_course_id_courses_id_fk";
--> statement-breakpoint
ALTER TABLE "role_scope" DROP CONSTRAINT "role_scope_instructor_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_scope" ADD CONSTRAINT "role_scope_instructor_id_user_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;