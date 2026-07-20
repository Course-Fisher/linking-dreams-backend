ALTER TABLE "transactions" ADD COLUMN "payment_proof_url" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "payment_proof_public_id" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "contact_phone" varchar(32);--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "payment_qr_image_url" text;