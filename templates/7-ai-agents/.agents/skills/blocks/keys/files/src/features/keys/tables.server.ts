import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    hash: text().notNull().unique(),
    /** Whoever may write may read too. */
    may: text().$type<"read" | "write">().notNull(),
    /** After this it opens nothing. */
    endsAt: timestamp("ends_at", { withTimezone: true, precision: 3 }).notNull(),
    /** To the hour. A key that nobody has used for months can go. */
    usedAt: timestamp("used_at", { withTimezone: true, precision: 3 }),
    createdAt: created,
  },
  (t) => [index().on(t.userId)],
);
