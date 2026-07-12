ALTER TABLE "courses" ADD COLUMN "language" varchar(50) DEFAULT 'English';--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "captions" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "discount_ends_at" timestamp;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "has_certificate" boolean DEFAULT false NOT NULL;