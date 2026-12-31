import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { runs } from "../chat/tables.server.ts";

/** Commands that still run in a sandbox. A row is there from the start of one until its result is written down. */
export const commands = pgTable(
  "commands",
  {
    /** The run and the call that wanted it, so a call starts its command once. */
    key: text().primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    box: text().notNull(),
    /** Its number in the sandbox. */
    ref: text().notNull(),
    /** Who makes a result out of it, see `Ending`. */
    kind: text().notNull(),
    until: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.runId)],
);
