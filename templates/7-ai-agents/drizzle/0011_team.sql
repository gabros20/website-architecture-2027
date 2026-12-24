CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"about" text NOT NULL,
	"instructions" text NOT NULL,
	"tools" json NOT NULL,
	"model" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"thread_id" uuid,
	"run_id" uuid,
	"call" text,
	"model" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_call_unique" UNIQUE("call")
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"place" integer NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"member" text,
	"after" json NOT NULL,
	"run_id" uuid,
	"until" timestamp (3) with time zone,
	"left" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
DROP INDEX "one_answer";--> statement-breakpoint
ALTER TABLE "threads" ADD COLUMN "helper" text;--> statement-breakpoint
ALTER TABLE "threads" ADD COLUMN "from" uuid;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_name" ON "members" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE INDEX "plans_user_id_created_at_index" ON "plans" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "plans_thread_id_index" ON "plans" USING btree ("thread_id");--> statement-breakpoint
CREATE INDEX "plans_to_do" ON "plans" USING btree ("id") WHERE "plans"."state" = 'on';--> statement-breakpoint
CREATE UNIQUE INDEX "one_place" ON "tasks" USING btree ("plan_id","place");--> statement-breakpoint
CREATE INDEX "tasks_run_id_index" ON "tasks" USING btree ("run_id");--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_from_threads_id_fk" FOREIGN KEY ("from") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "threads_from_index" ON "threads" USING btree ("from");--> statement-breakpoint
CREATE UNIQUE INDEX "one_answer" ON "runs" USING btree ("thread_id") WHERE "runs"."status" in ('working', 'waiting', 'away');