import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { threads } from "../chat/tables.server.ts";

/** active: the assistant knows it. suggested: it only concluded this, and the person has not decided yet. */
export type MemoryState = "active" | "suggested";

/** One thing about one person, in one sentence. A row never changes: a correction is a new row. */
export const memories = pgTable(
  "memories",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Where it was learned. It goes with that conversation. Empty when the person wrote it down. */
    threadId: uuid("thread_id").references(() => threads.id, { onDelete: "cascade" }),
    text: text().notNull(),
    /** The words of the person that it rests on. */
    quote: text(),
    state: text().$type<MemoryState>().notNull(),
    /** Takes the place of this one as soon as it is active. */
    instead: uuid(),
    /** The call that made it. When a server dies and the call runs again, it finds its own work here. */
    call: text().unique(),
    createdAt: created,
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.threadId)],
);
