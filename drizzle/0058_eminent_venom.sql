ALTER TABLE "courses" ALTER COLUMN "start_time" SET DATA TYPE timestamp with time zone USING "start_time" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "end_time" SET DATA TYPE timestamp with time zone USING "end_time" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "course_modules" ALTER COLUMN "live_started_at" SET DATA TYPE timestamp with time zone USING "live_started_at" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "course_modules" ALTER COLUMN "live_ended_at" SET DATA TYPE timestamp with time zone USING "live_ended_at" AT TIME ZONE 'UTC';
