ALTER TABLE "usage" ADD COLUMN "task" text;--> statement-breakpoint
ALTER TABLE "usage" ADD COLUMN "started_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "usage" ADD COLUMN "first" integer;--> statement-breakpoint
ALTER TABLE "usage" ADD COLUMN "failed" boolean DEFAULT false NOT NULL;