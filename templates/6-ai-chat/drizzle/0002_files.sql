-- Only an administrator may do this. Neon, Supabase and RDS allow it, and on your own server deploy/compose.yml has
-- already done it, so this line finds it there.
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"pages" integer NOT NULL,
	"letters" integer NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passages" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "passages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"file_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"place" integer NOT NULL,
	"page" integer NOT NULL,
	"heading" text NOT NULL,
	"text" text NOT NULL,
	"words" "tsvector" GENERATED ALWAYS AS (to_tsvector('english', (heading || ' ' || text)) || to_tsvector('hungarian', (heading || ' ' || text)) || to_tsvector('hungarian', regexp_replace(normalize((heading || ' ' || text), NFD), '[\u0300-\u036f]', '', 'g'))) STORED NOT NULL,
	"meaning" halfvec(1024),
	"read_by" text
);
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passages" ADD CONSTRAINT "passages_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passages" ADD CONSTRAINT "passages_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_user_id_index" ON "files" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passages_file_id_place_index" ON "passages" USING btree ("file_id","place");--> statement-breakpoint
CREATE INDEX "passages_user_id_index" ON "passages" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passages_words_index" ON "passages" USING gin ("words");