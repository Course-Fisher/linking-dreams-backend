DROP TABLE "split_offers" CASCADE;--> statement-breakpoint
ALTER TABLE "instructor_profiles" DROP COLUMN "split_percentage";--> statement-breakpoint
DROP TYPE "public"."split_offer_proposed_by";--> statement-breakpoint
DROP TYPE "public"."split_offer_status";