ALTER TABLE "usage" DROP CONSTRAINT "usage_user_id_owners_id_fk";
--> statement-breakpoint
ALTER TABLE "usage" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "why" text;--> statement-breakpoint
ALTER TABLE "usage_holds" ADD COLUMN "call" json;--> statement-breakpoint
ALTER TABLE "usage" ADD COLUMN "reasoning" integer;--> statement-breakpoint
ALTER TABLE "usage" ADD COLUMN "labels" json;--> statement-breakpoint
ALTER TABLE "usage" ADD CONSTRAINT "usage_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE set null ON UPDATE no action;