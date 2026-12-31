ALTER TABLE "callers" ADD COLUMN "agents" json;--> statement-breakpoint
ALTER TABLE "callers" ADD COLUMN "apps" json DEFAULT '[]'::json;--> statement-breakpoint
-- The key from the settings belongs to whoever runs the service.
UPDATE "callers" SET "apps" = NULL WHERE "name" = 'main';
