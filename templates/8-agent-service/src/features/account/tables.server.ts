import { index, pgTable, text } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { callers } from "../callers/tables.server.ts";

/** Whose tasks, limits and rules something is: a caller, or a person that a caller asks for. The engine calls this
 * `user` everywhere. The assistant of 7-ai-agents has people with a login in its place. */
export const user = pgTable(
  "owners",
  {
    /** "web", or "web/ada" when the caller "web" asks for its user "ada". */
    id: text().primaryKey(),
    caller: text()
      .notNull()
      .references(() => callers.name, { onDelete: "cascade" }),
    createdAt: created,
  },
  (t) => [index().on(t.caller, t.createdAt)],
);
