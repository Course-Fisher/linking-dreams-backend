CREATE TYPE "public"."course_label" AS ENUM('best_seller', 'hot_new', 'value_for_money', 'none');--> statement-breakpoint
CREATE TYPE "public"."showcase_rail_key" AS ENUM('recommended', 'featured');--> statement-breakpoint
CREATE TABLE "showcase_rail_courses" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "showcase_rail_courses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"rail_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "showcase_rails" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "showcase_rails_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"key" "showcase_rail_key" NOT NULL,
	"category_id" integer,
	"title" varchar(255) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "phone_number_verified" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "whatsapp_number" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "date_of_birth" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "academic" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "is_value_for_money" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "label_override" "course_label";--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "total_seats" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "is_hidden_from_app" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "includes" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "support_whatsapp" varchar(50);--> statement-breakpoint
ALTER TABLE "showcase_rail_courses" ADD CONSTRAINT "showcase_rail_courses_rail_id_showcase_rails_id_fk" FOREIGN KEY ("rail_id") REFERENCES "public"."showcase_rails"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showcase_rail_courses" ADD CONSTRAINT "showcase_rail_courses_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showcase_rails" ADD CONSTRAINT "showcase_rails_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_showcase_rail_course" ON "showcase_rail_courses" USING btree ("rail_id","course_id");--> statement-breakpoint
CREATE INDEX "idx_showcase_rail_courses_rail" ON "showcase_rail_courses" USING btree ("rail_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_showcase_rail_key_category" ON "showcase_rails" USING btree ("key","category_id");--> statement-breakpoint
CREATE INDEX "idx_showcase_rails_category" ON "showcase_rails" USING btree ("category_id");