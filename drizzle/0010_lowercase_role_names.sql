UPDATE "member" SET "role" = lower("role") WHERE "role" <> lower("role");--> statement-breakpoint
DELETE FROM "role_scope" r WHERE r."role" <> lower(r."role") AND EXISTS (SELECT 1 FROM "role_scope" k WHERE k."organization_id" = r."organization_id" AND k."role" = lower(r."role"));--> statement-breakpoint
UPDATE "role_scope" SET "role" = lower("role") WHERE "role" <> lower("role");
