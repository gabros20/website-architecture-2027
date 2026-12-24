CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"thread_id" uuid,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"text" text NOT NULL,
	"state" text NOT NULL,
	"strangers" boolean DEFAULT false NOT NULL,
	"call" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_call_unique" UNIQUE("call")
);
--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "skills_user_id_created_at_index" ON "skills" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_active_skill" ON "skills" USING btree ("user_id","name") WHERE "skills"."state" = 'active';