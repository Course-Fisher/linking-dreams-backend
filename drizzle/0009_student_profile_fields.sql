ALTER TABLE "user" ADD COLUMN "current_address" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_address" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "occupation" text;--> statement-breakpoint
UPDATE "user" SET "current_address" = "address" WHERE "current_address" IS NULL AND "address" IS NOT NULL;
