DROP INDEX "uq_role_scope_category";--> statement-breakpoint
DROP INDEX "uq_role_scope_course";--> statement-breakpoint
DROP INDEX "uq_role_scope_instructor";--> statement-breakpoint

DELETE FROM "role_scope" a USING "role_scope" b
  WHERE a."category_id" IS NOT NULL AND b."category_id" IS NOT NULL
    AND a."organization_id" = b."organization_id"
    AND a."role" = b."role"
    AND a."category_id" = b."category_id"
    AND a."id" > b."id";--> statement-breakpoint
DELETE FROM "role_scope" a USING "role_scope" b
  WHERE a."course_id" IS NOT NULL AND b."course_id" IS NOT NULL
    AND a."organization_id" = b."organization_id"
    AND a."role" = b."role"
    AND a."course_id" = b."course_id"
    AND a."id" > b."id";--> statement-breakpoint
DELETE FROM "role_scope" a USING "role_scope" b
  WHERE a."instructor_id" IS NOT NULL AND b."instructor_id" IS NOT NULL
    AND a."organization_id" = b."organization_id"
    AND a."role" = b."role"
    AND a."instructor_id" = b."instructor_id"
    AND a."id" > b."id";--> statement-breakpoint

ALTER TABLE "role_scope" DROP COLUMN "resource";--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_scope_category" ON "role_scope" USING btree ("organization_id","role","category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_scope_course" ON "role_scope" USING btree ("organization_id","role","course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_scope_instructor" ON "role_scope" USING btree ("organization_id","role","instructor_id");
