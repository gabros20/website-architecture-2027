import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { threads } from "../chat/tables.server.ts";

/** active: the assistant may use it. draft: it wrote this, and the person has not read it yet. */
export type SkillState = "active" | "draft";

/** How this person wants something done. A row never changes: a change is a new row that takes the place of the old. */
export const skills = pgTable(
  "skills",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, { onDelete: "set null" }),
    name: text().notNull(),
    description: text().notNull(),
    text: text().notNull(),
    state: text().$type<SkillState>().notNull(),
    /** The assistant had read words of strangers before it wrote this. */
    strangers: boolean().default(false).notNull(),
    /** The call that made it. When a server dies and the call runs again, it finds its own work here. */
    call: text().unique(),
    createdAt: created,
  },
  (t) => [
    index().on(t.userId, t.createdAt),
    index().on(t.threadId),
    uniqueIndex("one_active_skill")
      .on(t.userId, t.name)
      .where(sql`${t.state} = 'active'`),
  ],
);
