ALTER TABLE "member" DROP CONSTRAINT "member_line_manager_fk";
--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "role" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "expires_at" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_slug_uidx" ON "organization" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "designation";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "department";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "line_manager_id";