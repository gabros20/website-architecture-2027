CREATE INDEX "session_expires_at_index" ON "session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "usage_windows_user_id_index" ON "usage_windows" USING btree ("user_id");