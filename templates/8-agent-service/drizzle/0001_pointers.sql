ALTER TABLE "callers" ADD COLUMN "agents" json;--> statement-breakpoint
ALTER TABLE "callers" ADD COLUMN "apps" json DEFAULT '[]'::json;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "shape" text;--> statement-breakpoint
ALTER TABLE "task_groups" ADD COLUMN "hours" integer;--> statement-breakpoint
CREATE INDEX "owners_caller_created_at_index" ON "owners" USING btree ("caller","created_at");--> statement-breakpoint
CREATE INDEX "usage_windows_user_id_index" ON "usage_windows" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "task_messages_task_index" ON "task_messages" USING btree ("task");--> statement-breakpoint
CREATE INDEX "commands_run_id_index" ON "commands" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "channel_posts_owner_index" ON "channel_posts" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "calls_owner_index" ON "calls" USING btree ("owner");