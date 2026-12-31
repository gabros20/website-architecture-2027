CREATE INDEX "session_expires_at_index" ON "session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "plans_run_id_index" ON "plans" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "usage_windows_user_id_index" ON "usage_windows" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "builds_project_id_index" ON "builds" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "builds_from_index" ON "builds" USING btree ("from");--> statement-breakpoint
CREATE INDEX "commands_run_id_index" ON "commands" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "skills_thread_id_index" ON "skills" USING btree ("thread_id");--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_checked_by_unique" UNIQUE("checked_by");