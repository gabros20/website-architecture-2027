ALTER TABLE "runs" ADD COLUMN "tries" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "runs_thread_id_seq_index" ON "runs" USING btree ("thread_id","seq");