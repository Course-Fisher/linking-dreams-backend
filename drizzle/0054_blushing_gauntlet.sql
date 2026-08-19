ALTER TABLE "notifications" ADD COLUMN "broadcast_id" text;--> statement-breakpoint
CREATE INDEX "idx_notifications_broadcast_id" ON "notifications" USING btree ("broadcast_id");