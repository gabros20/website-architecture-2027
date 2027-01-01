ALTER TABLE "usage" ADD COLUMN "guessed" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "usage_windows" ADD COLUMN "guessed" bigint DEFAULT 0 NOT NULL;