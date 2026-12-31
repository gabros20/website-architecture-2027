import { pgTable, text } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** What has been handled. Rows older than a month can go: nobody repeats that late. */
export const webhooks = pgTable("webhooks", { id: text().primaryKey(), createdAt: created });
