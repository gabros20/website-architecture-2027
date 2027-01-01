import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import type { Notice } from "./notice.ts";

export const notices = pgTable(
  "notices",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    what: jsonb().$type<Notice>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created,
  },
  (t) => [index().on(t.userId, t.createdAt)],
);
