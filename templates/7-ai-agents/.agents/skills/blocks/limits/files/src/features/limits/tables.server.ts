import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const limits = pgTable(
  "limits",
  {
    key: text().primaryKey(),
    count: integer().notNull(),
    until: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.until)],
);
