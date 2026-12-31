import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

/** What can happen, with what its sentence needs. Add yours here, and a sentence for it in every language. */
export type Notice = { kind: "invited"; team: string } | { kind: "answered"; by: string; question: string };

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
