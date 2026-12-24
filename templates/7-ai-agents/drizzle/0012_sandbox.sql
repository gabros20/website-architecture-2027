CREATE TABLE "commands" (
	"key" text PRIMARY KEY NOT NULL,
	"runId" uuid NOT NULL,
	"box" text NOT NULL,
	"ref" text NOT NULL,
	"kind" text NOT NULL,
	"until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "commands" ADD CONSTRAINT "commands_runId_runs_id_fk" FOREIGN KEY ("runId") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;