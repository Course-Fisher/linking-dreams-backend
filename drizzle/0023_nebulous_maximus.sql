CREATE TABLE "faqs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "faqs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"question" varchar(500) NOT NULL,
	"answer" text NOT NULL,
	"category" varchar(100),
	"order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "contact_address" text;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "contact_hours" varchar(255);--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "map_url" text;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "terms_content" text;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "privacy_content" text;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "terms_content_updated_at" timestamp;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "privacy_content_updated_at" timestamp;--> statement-breakpoint
CREATE INDEX "idx_faqs_published_order" ON "faqs" USING btree ("is_published","order");