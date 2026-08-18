CREATE TABLE "ui_preferences" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"font_scale" text DEFAULT 'md' NOT NULL,
	"density" text DEFAULT 'comfortable' NOT NULL,
	"radius" text DEFAULT 'md' NOT NULL,
	"accent" text DEFAULT 'default' NOT NULL,
	"content_width" text DEFAULT 'default' NOT NULL,
	"reduced_motion" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ui_preferences_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "ui_preferences" ADD CONSTRAINT "ui_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;