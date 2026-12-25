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
	"listening" boolean DEFAULT true NOT NULL,
	"over" boolean DEFAULT false NOT NULL,
	"seen" integer DEFAULT -1 NOT NULL,
	"looked_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "channel_heard" ADD CONSTRAINT "channel_heard_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_run_runs_id_fk" FOREIGN KEY ("run") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_tasks" ADD CONSTRAINT "channel_tasks_task_threads_id_fk" FOREIGN KEY ("task") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_tasks" ADD CONSTRAINT "channel_tasks_owner_owners_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "channel_posts_to_do" ON "channel_posts" USING btree ("owner","n") WHERE "channel_posts"."state" = 'todo';--> statement-breakpoint
CREATE INDEX "channel_tasks_owner_created_at_index" ON "channel_tasks" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "channel_listening" ON "channel_tasks" USING btree ("looked_at") WHERE "channel_tasks"."listening";