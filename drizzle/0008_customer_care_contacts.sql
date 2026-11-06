CREATE TYPE "public"."customer_care_channel" AS ENUM('phone', 'email', 'whatsapp', 'viber', 'messenger', 'telegram', 'other');--> statement-breakpoint
CREATE TABLE "customer_care_contacts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "customer_care_contacts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"label" varchar(100) NOT NULL,
	"channel" "customer_care_channel" NOT NULL,
	"value" varchar(255) NOT NULL,
	"description" text,
	"available_hours" varchar(255),
	"order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_customer_care_contacts_active_order" ON "customer_care_contacts" USING btree ("is_active","order");