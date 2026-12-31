import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  json,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { runs, threads } from "../chat/tables.server.ts";

const owner = text("user_id")
  .notNull()
  .references(() => user.id, { onDelete: "cascade" });

/** A helper that somebody described: what it is good at, how it works, and what it may use. */
export const members = pgTable(
  "members",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    name: text().notNull(),
    /** When to give it something. The assistant sees only this. */
    about: text().notNull(),
    instructions: text().notNull(),
    /** The names of its tools. */
    tools: json().$type<string[]>().notNull(),
    /** Empty for the model of whoever gives it a task. */
    model: text(),
    createdAt: created,
  },
  (t) => [uniqueIndex("one_name").on(t.userId, sql`lower(${t.name})`)],
);

/** draft: the assistant proposes it. on: its tasks start as soon as they can. over: nothing can go on. */
export type PlanState = "draft" | "on" | "over";

/** Tasks that belong together. An answer waits for its plan, or a person started it and looks at it later. */
export const plans = pgTable(
  "plans",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    title: text().notNull(),
    state: text().$type<PlanState>().notNull(),
    /** The conversation that made it. It goes with that one. Empty when a person wrote it. */
    threadId: uuid("thread_id").references((): AnyPgColumn => threads.id, { onDelete: "cascade" }),
    /** This answer waits until the plan is over. */
    runId: uuid("run_id").references(() => runs.id, { onDelete: "cascade" }),
    /** The call that made it. When a server dies and the call runs again, it finds its own work here. */
    call: text().unique(),
    model: text().notNull(),
    createdAt: created,
  },
  (t) => [
    index().on(t.userId, t.createdAt),
    index().on(t.threadId),
    index().on(t.runId),
    index("plans_to_do")
      .on(t.id)
      .where(sql`${t.state} = 'on'`),
  ],
);

/** One piece of work for one helper. How it stands is the state of its run, and what it found is its last answer. */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid().primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    /** The first one is 1. */
    place: integer().notNull(),
    title: text().notNull(),
    text: text().notNull(),
    /** The name of a member. Empty for a helper that only reads. */
    member: text(),
    /** The places of the tasks that have to be done before. It gets what they found. */
    after: json().$type<number[]>().notNull(),
    runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }),
    /** It has to be done by then. */
    until: timestamp({ withTimezone: true, precision: 3 }),
    /** Somebody stopped it before it began. */
    left: boolean().default(false).notNull(),
  },
  (t) => [uniqueIndex("one_place").on(t.planId, t.place), index().on(t.runId)],
);
