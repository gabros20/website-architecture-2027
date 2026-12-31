ALTER TABLE "entries" ADD COLUMN "by" text;--> statement-breakpoint
ALTER TABLE "inbox" ADD COLUMN "by" text;--> statement-breakpoint
-- The first words of a helper came from whoever sent it, never from the person.
UPDATE "entries" SET "by" = 'model' FROM "threads" WHERE "threads"."id" = "entries"."thread_id" AND "threads"."from" IS NOT NULL AND "entries"."seq" = 0;
