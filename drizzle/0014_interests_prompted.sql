ALTER TABLE "user" ADD COLUMN "interests_prompted_at" timestamp;--> statement-breakpoint
UPDATE "user" SET "interests_prompted_at" = now() WHERE "interests_prompted_at" IS NULL;