import { timestamp } from "drizzle-orm/pg-core";

// Milliseconds, like a Date in JavaScript. Postgres keeps microseconds without this, and "older than this row" would then
// skip the rows of the same millisecond.
const moment = { withTimezone: true, precision: 3 } as const;

/** When a row was made and last changed. For any table: `createdAt: created, updatedAt: updated`. */
export const created = timestamp("created_at", moment).defaultNow().notNull();
export const updated = timestamp("updated_at", moment)
  .defaultNow()
  .$onUpdate(() => new Date())
  .notNull();
