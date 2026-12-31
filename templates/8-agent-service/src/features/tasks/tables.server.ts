import { sql } from "drizzle-orm";
import { bigint, foreignKey, index, integer, json, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { runs, threads } from "../chat/tables.server.ts";

const task = () =>
  uuid()
    .notNull()
    .references(() => threads.id, { onDelete: "cascade" });
const owner = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/** Tasks that share their money. Whoever starts the first one says how much, and for how many hours: then it begins
 * anew. Without them it is all there ever is. */
export const groups = pgTable(
  "task_groups",
  {
    owner: owner(),
    name: text().notNull(),
    most: bigint({ mode: "number" }).notNull(),
    hours: integer(),
    createdAt: created,
  },
  (t) => [primaryKey({ columns: [t.owner, t.name] })],
);

/** A task is a conversation with an agent. What was said is in `threads`, how it goes in `runs`. Here is what it got
 * from its agent on the way. The folder of the agent may change meanwhile, the task doesn't. */
export const tasks = pgTable(
  "tasks",
  {
    id: task().primaryKey(),
    owner: owner(),
    agent: text().notNull(),
    /** Which state of its folder. */
    version: text().notNull(),
    tools: json().$type<string[]>().notNull(),
    /** Calls of the model for one answer. None in a flow, where code decides what is next. */
    steps: integer().notNull(),
    /** In billionths of a dollar. */
    most: bigint({ mode: "number" }).notNull(),
    group: text(),
    /** The task that asked for this one, and the call of its tool that waits for the result. */
    parent: uuid().references(() => threads.id, { onDelete: "cascade" }),
    call: text().unique(),
    /** What was asked for, as a hash: the same id with something else in it is a mistake of the caller. */
    asked: text().notNull(),
    createdAt: created,
  },
  (t) => [
    index().on(t.owner, t.createdAt),
    index().on(t.owner, t.group),
    index().on(t.parent),
    foreignKey({ columns: [t.owner, t.group], foreignColumns: [groups.owner, groups.name] }).onDelete("cascade"),
  ],
);

/** The numbers of messages that arrived, so sending one twice says it once. */
export const messages = pgTable(
  "task_messages",
  {
    id: uuid().primaryKey(),
    task: task(),
    asked: text().notNull(),
    createdAt: created,
  },
  (t) => [index().on(t.task)],
);

export const isFlow = ({ steps }: { steps: number }) => steps === 0;

/** The newest answer of a task. */
export const isLast = sql`${runs.seq} = (select max(r.seq) from ${runs} r where r.thread_id = ${tasks.id})`;
