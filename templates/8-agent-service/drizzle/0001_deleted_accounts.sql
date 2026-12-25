ALTER TABLE "usage_holds" DROP CONSTRAINT "usage_holds_user_id_owners_id_fk";
--> statement-breakpoint
ALTER TABLE "usage_holds" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "usage_holds" ADD CONSTRAINT "usage_holds_user_id_owners_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."owners"("id") ON DELETE set null ON UPDATE no action;