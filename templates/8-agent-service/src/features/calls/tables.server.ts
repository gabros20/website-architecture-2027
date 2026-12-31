import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

/** Calls that are going on. A row goes away with its call, and a call with its row. */
export const calls = pgTable(
  "calls",
  {
    /** Its number at the provider. */
    id: text().primaryKey(),
    /** What is said goes to this task. It may not be there yet: the first request begins it. */
    task: uuid().unique().notNull(),
    owner: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caller: text().notNull(),
    agent: text().notNull(),
    /** The last news of the task that the person heard. */
    told: text().default("").notNull(),
    /** The money put aside for the next answer. */
    held: uuid(),
    /** The server that listens, and until when it has the call. When it dies, another one goes on. */
    server: uuid(),
    until: timestamp({ withTimezone: true, precision: 3 }).defaultNow().notNull(),
    createdAt: created,
  },
  (t) => [index().on(t.owner)],
);
