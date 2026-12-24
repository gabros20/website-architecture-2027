import { boolean, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "../chat/tables.server.ts";

/** What a person thinks of an answer. It goes with its conversation, which also has the instructions, the tools and the
 * model that made the answer. */
export const feedback = pgTable(
  "feedback",
  {
    runId: uuid("run_id")
      .primaryKey()
      .references(() => runs.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    good: boolean().notNull(),
    /** What was wrong. */
    reason: text(),
    /** What would have been right. With it the answer becomes a case, see cases.server.ts. */
    better: text(),
    createdAt: created,
  },
  (t) => [index().on(t.userId), index().on(t.createdAt)],
);
