import { timestamp } from "drizzle-orm/pg-core";

/** When a row was made and last changed. For any table: `createdAt: created, updatedAt: updated`. */
export const created = timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
export const updated = timestamp("updated_at", { withTimezone: true })
  .defaultNow()
  .$onUpdate(() => new Date())
  .notNull();
