CREATE TABLE "commands" (
	"key" text PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"box" text NOT NULL,
	"ref" text NOT NULL,
	"kind" text NOT NULL,
	"until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "commands" ADD CONSTRAINT "commands_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;