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

/** Wrong passwords and codes in each hour. Whose they were isn't written down. */
export const missed = pgTable("missed_sign_ins", {
  hour: time("hour").primaryKey(),
  count: integer().notNull(),
});
