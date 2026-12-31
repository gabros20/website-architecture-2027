CREATE TABLE "callers" (
	"name" text PRIMARY KEY NOT NULL,
	"hash" text,
	"may" json NOT NULL,
	"agents" json,
	"apps" json DEFAULT '[]'::json,
	"dollars" double precision NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "callers_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "owners" (
	"id" text PRIMARY KEY NOT NULL,
	"caller" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"thread_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"message" json NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entries_thread_id_seq_pk" PRIMARY KEY("thread_id","seq")
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"thread_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notes_thread_id_seq_pk" PRIMARY KEY("thread_id","seq")
);
--> statement-breakpoint
CREATE TABLE "run_pieces" (
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"parts" json NOT NULL,
	CONSTRAINT "run_pieces_run_id_seq_pk" PRIMARY KEY("run_id","seq")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"thread_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"seq" integer NOT NULL,
	"status" text DEFAULT 'working' NOT NULL,
	"stop" boolean DEFAULT false NOT NULL,
	"lease" integer DEFAULT 0 NOT NULL,
	"until" timestamp (3) with time zone,
	"crashes" integer DEFAULT 0 NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"steps" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp (3) with time zone,
	"why" text,
	"traced" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "threads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"model" text NOT NULL,
	"instructions" text NOT NULL,
	"strangers" boolean DEFAULT false NOT NULL,
	"private" boolean DEFAULT false NOT NULL,
	"tools" json,
	"helper" text,
	"from" uuid,
	"notes" integer,
	"clean" integer DEFAULT 0 NOT NULL,
	"length" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inbox" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "operations" (
	"run_id" uuid NOT NULL,
	"call_id" text NOT NULL,
	"tool" text NOT NULL,
	"input" json NOT NULL,
	"status" text NOT NULL,
	"shape" text,
	"result" text,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"decided_at" timestamp (3) with time zone,
	"lease" integer,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp (3) with time zone,
	"ended_at" timestamp (3) with time zone,
	CONSTRAINT "operations_run_id_call_id_pk" PRIMARY KEY("run_id","call_id")
);
--> statement-breakpoint
CREATE TABLE "rules" (
	"user_id" text NOT NULL,
	"tool" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rules_user_id_tool_pk" PRIMARY KEY("user_id","tool")
);
--> statement-breakpoint
CREATE TABLE "usage_holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"amount" bigint NOT NULL,
	"call" json,
	"lines" json NOT NULL,
	"until" timestamp (3) with time zone NOT NULL,
	"spent" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"about" uuid,
	"model" text NOT NULL,
	"fresh" integer NOT NULL,
	"cached" integer NOT NULL,
	"written" integer NOT NULL,
	"output" integer NOT NULL,
	"reasoning" integer,
	"cost" bigint NOT NULL,
	"reported" boolean NOT NULL,
	"task" text,
	"labels" json,
	"started_at" timestamp (3) with time zone,
	"first" integer,
	"failed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_windows" (
	"key" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"used" bigint DEFAULT 0 NOT NULL,
	"held" bigint DEFAULT 0 NOT NULL,
	"started_at" timestamp (3) with time zone NOT NULL,
	"ends_at" timestamp (3) with time zone
);
--> statement-breakpoint
CREATE TABLE "task_groups" (
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"most" bigint NOT NULL,
	"hours" integer,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_groups_owner_name_pk" PRIMARY KEY("owner","name")
);
--> statement-breakpoint
CREATE TABLE "task_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"task" uuid NOT NULL,
	"asked" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"agent" text NOT NULL,
	"version" text NOT NULL,
	"tools" json NOT NULL,
	"steps" integer NOT NULL,
	"most" bigint NOT NULL,
	"group" text,
	"parent" uuid,
	"call" text,
	"asked" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tasks_call_unique" UNIQUE("call")
);
--> statement-breakpoint
CREATE TABLE "commands" (
	"key" text PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"box" text NOT NULL,
	"ref" text NOT NULL,
	"kind" text NOT NULL,
	"until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channel_heard" (
	"owner" text NOT NULL,
	"id" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "channel_heard_owner_id_pk" PRIMARY KEY("owner","id")
);
--> statement-breakpoint
CREATE TABLE "channel_posts" (
	"n" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "channel_posts_n_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"owner" text NOT NULL,
	"place" text DEFAULT '' NOT NULL,
	"run" uuid NOT NULL,
	"task" uuid NOT NULL,
	"call" text DEFAULT '' NOT NULL,
	"part" integer DEFAULT 0 NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"state" text DEFAULT 'todo' NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"after" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "channel_posts_run_task_call_part_unique" UNIQUE("run","task","call","part")
);
--> statement-breakpoint
CREATE TABLE "channel_tasks" (
	"task" uuid PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"place" text DEFAULT '' NOT NULL,
	"listening" boolean DEFAULT true NOT NULL,
	"over" boolean DEFAULT false NOT NULL,
	"spoken" boolean DEFAULT false NOT NULL,
	"seen" integer DEFAULT -1 NOT NULL,
	"looked_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
ALTER TABLE "owners" ADD CONSTRAINT "owners_caller_callers_name_fk" FOREIGN KEY ("caller") REFERENCES "public"."callers"("name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_pieces" ADD CONSTRAINT "run_pieces_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_from_threads_id_fk" FOREIGN KEY ("from") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operations" ADD CONSTRAINT "operations_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules" ADD CONSTRAINT "rules_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_holds" ADD CONSTRAINT "usage_holds_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage" ADD CONSTRAINT "usage_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_windows" ADD CONSTRAINT "usage_windows_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_groups" ADD CONSTRAINT "task_groups_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_messages" ADD CONSTRAINT "task_messages_task_threads_id_fk" FOREIGN KEY ("task") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_id_threads_id_fk" FOREIGN KEY ("id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parent_threads_id_fk" FOREIGN KEY ("parent") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_owner_group_task_groups_owner_name_fk" FOREIGN KEY ("owner","group") REFERENCES "public"."task_groups"("owner","name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commands" ADD CONSTRAINT "commands_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_heard" ADD CONSTRAINT "channel_heard_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_run_runs_id_fk" FOREIGN KEY ("run") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_tasks" ADD CONSTRAINT "channel_tasks_task_threads_id_fk" FOREIGN KEY ("task") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_tasks" ADD CONSTRAINT "channel_tasks_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "runs_user_id_created_at_index" ON "runs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "runs_ended_at_index" ON "runs" USING btree ("ended_at");--> statement-breakpoint
CREATE INDEX "runs_thread_id_seq_index" ON "runs" USING btree ("thread_id","seq");--> statement-breakpoint
CREATE INDEX "runs_to_do" ON "runs" USING btree ("until") WHERE "runs"."status" = 'working';--> statement-breakpoint
CREATE UNIQUE INDEX "one_answer" ON "runs" USING btree ("thread_id") WHERE "runs"."status" in ('working', 'waiting', 'away');--> statement-breakpoint
CREATE INDEX "threads_user_id_updated_at_index" ON "threads" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "threads_from_index" ON "threads" USING btree ("from");--> statement-breakpoint
CREATE INDEX "inbox_run_id_index" ON "inbox" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "usage_holds_user_id_until_index" ON "usage_holds" USING btree ("user_id","until");--> statement-breakpoint
CREATE INDEX "usage_user_id_created_at_index" ON "usage" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "usage_about_index" ON "usage" USING btree ("about");--> statement-breakpoint
CREATE INDEX "tasks_owner_created_at_index" ON "tasks" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "tasks_owner_group_index" ON "tasks" USING btree ("owner","group");--> statement-breakpoint
CREATE INDEX "tasks_parent_index" ON "tasks" USING btree ("parent");--> statement-breakpoint
CREATE INDEX "channel_posts_to_do" ON "channel_posts" USING btree ("owner","n") WHERE "channel_posts"."state" = 'todo';--> statement-breakpoint
CREATE INDEX "channel_tasks_owner_created_at_index" ON "channel_tasks" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "channel_listening" ON "channel_tasks" USING btree ("looked_at") WHERE "channel_tasks"."listening";