ALTER TABLE "transactions" ADD COLUMN "invoice_image" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "invoice_image_public_id" text;--> statement-breakpoint
ALTER TABLE "settlements" ADD COLUMN "invoice_image" text;--> statement-breakpoint
ALTER TABLE "settlements" ADD COLUMN "invoice_image_public_id" text;