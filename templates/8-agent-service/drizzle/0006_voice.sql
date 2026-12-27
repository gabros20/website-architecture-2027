CREATE TABLE "calls" (
	"id" text PRIMARY KEY NOT NULL,
	"task" uuid NOT NULL,
	"owner" text NOT NULL,
	"caller" text NOT NULL,
	"agent" text NOT NULL,
	"told" text DEFAULT '' NOT NULL,
	"held" uuid,
	"server" uuid,
	"until" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calls_task_unique" UNIQUE("task")
);
--> statement-breakpoint
ALTER TABLE "channel_tasks" ADD COLUMN "spoken" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;