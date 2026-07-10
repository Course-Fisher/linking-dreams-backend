ALTER TABLE "courses" ADD COLUMN "subtitle" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "what_you_will_learn" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "requirements" jsonb DEFAULT '[]'::jsonb;