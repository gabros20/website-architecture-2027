import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true }).defaultNow().notNull();

/** One row for each kind of error. */
export const faults = pgTable("faults", {
  key: text().primaryKey(),
  what: text().notNull(),
  place: text().notNull(),
  count: integer().notNull(),
  /** How many there were when somebody was told last. 0: nobody knows of it yet. */
  told: integer().default(0).notNull(),
  firstAt: time("first_at"),
  lastAt: time("last_at"),
});
