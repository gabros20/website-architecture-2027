import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });

/** What the last answers were. One row for each watch, made by itself. */
export const watches = pgTable("watches", {
  name: text().primaryKey(),
  askedAt: time("asked_at").defaultNow().notNull(),
  /** Null: it couldn't be asked. */
  count: integer().default(0),
  /** When it began to be wrong, and when somebody was told last. Null while everything is fine. */
  since: time("since"),
  toldAt: time("told_at"),
});
