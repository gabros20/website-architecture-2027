CREATE TABLE "builds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"task" text NOT NULL,
	"model" text NOT NULL,
	"from" uuid,
	"call" text,
	"thread_id" uuid,
	"base" text,
	"changes" jsonb,
	"sum" text,
	"diff" text,
	"checked_by" text,
	"checked" text,
	"review" jsonb,
	"rounds" integer DEFAULT 0 NOT NULL,
	"flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"url" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "builds_call_unique" UNIQUE("call")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"installation" bigint NOT NULL,
	"github_id" bigint NOT NULL,
	"name" text NOT NULL,
	"setup" text DEFAULT '' NOT NULL,
	"check" text DEFAULT '' NOT NULL,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "projects_user_id_github_id_unique" UNIQUE("user_id","github_id")
);
--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_from_threads_id_fk" FOREIGN KEY ("from") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "builds_user_id_created_at_index" ON "builds" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "builds_thread_id_index" ON "builds" USING btree ("thread_id");