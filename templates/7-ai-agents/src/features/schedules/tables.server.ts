import { boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import type { Locale } from "../../words/locales.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "../chat/tables.server.ts";
import type { Repeat } from "./when.ts";

/** draft: the assistant proposed it. over: it was for one time. failing: it paused itself after three failures. */
export type ScheduleState = "draft" | "on" | "paused" | "failing" | "over";

/** A question that asks itself. Every time it becomes a conversation of its own. */
export const schedules = pgTable(
  "schedules",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text().notNull(),
    question: text().notNull(),
    model: text().notNull(),
    /** The plan, see when.ts. Day and time are those on the wall of the person. */
    start: text().notNull(),
    time: text().notNull(),
    repeat: text().$type<Repeat>().notNull(),
    zone: text().notNull(),
    /** Whether a mail says how it went, and in which language. */
    mail: boolean().notNull(),
    locale: text().$type<Locale>().notNull(),
    state: text().$type<ScheduleState>().notNull(),
    /** Only while it is on. */
    next: timestamp({ withTimezone: true, precision: 3 }),
    /** In a row. */
    failures: integer().default(0).notNull(),
    /** The last time. */
    runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }),
    /** The assistant had read words of strangers before it proposed this. */
    strangers: boolean().default(false).notNull(),
    /** The call that proposed it. When a server dies and the call runs again, it finds its own work here. */
    call: text().unique(),
    createdAt: created,
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.next), index().on(t.runId)],
);
