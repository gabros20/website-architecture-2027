CREATE TABLE "schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"question" text NOT NULL,
	"model" text NOT NULL,
	"start" text NOT NULL,
	"time" text NOT NULL,
	"repeat" text NOT NULL,
	"zone" text NOT NULL,
	"mail" boolean NOT NULL,
	"locale" text NOT NULL,
	"state" text NOT NULL,
	"next" timestamp (3) with time zone,
	"failures" integer DEFAULT 0 NOT NULL,
	"run_id" uuid,
	"strangers" boolean DEFAULT false NOT NULL,
	"call" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedules_call_unique" UNIQUE("call")
);
--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "schedules_user_id_created_at_index" ON "schedules" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "schedules_next_index" ON "schedules" USING btree ("next");--> statement-breakpoint
CREATE INDEX "schedules_run_id_index" ON "schedules" USING btree ("run_id");