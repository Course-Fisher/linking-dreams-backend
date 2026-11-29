ALTER TABLE "advertisements" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "advertisements" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "advertisements" ADD COLUMN "frequency" varchar(20) DEFAULT 'every_open' NOT NULL;--> statement-breakpoint
ALTER TABLE "advertisements" ADD COLUMN "close_delay_seconds" integer DEFAULT 0 NOT NULL;