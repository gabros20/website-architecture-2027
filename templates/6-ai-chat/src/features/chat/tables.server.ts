import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  json,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ModelMessage } from "ai";
import { created, updated } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import type { Part, Status } from "./part.ts";
import type { Shown } from "./sent.server.ts";

const owner = text("user_id")
  .notNull()
  .references(() => user.id, { onDelete: "cascade" });
const thread = uuid("thread_id")
  .notNull()
  .references(() => threads.id, { onDelete: "cascade" });

/** A conversation, and how the model gets to see it. Its instructions stay as they were when it began: a change in the
 * middle costs money, and some models refuse it. Tools and model may change with a new question. See sent.server.ts. */
export const threads = pgTable(
  "threads",
  {
    id: uuid().primaryKey(),
    userId: owner,
    title: text().notNull(),
    model: text().notNull(),
    instructions: text().notNull(),
    tools: json().$type<Shown[]>(),
    /** Its beginning is in the notes, up to this entry. */
    notes: integer(),
    /** Thinking before this entry stays out: something before it has changed since. */
    clean: integer().default(0).notNull(),
    /** How many entries it has. The next one gets this number. */
    length: integer().default(0).notNull(),
    createdAt: created,
    updatedAt: updated,
  },
  (t) => [index().on(t.userId, t.updatedAt)],
);

/** What was said, exactly as the model got it or gave it. Only ever added to. The column is json and not jsonb, which
 * would put the keys of an object into another order, and then the beginning of the conversation is no longer the same. */
export const entries = pgTable(
  "entries",
  { threadId: thread, seq: integer().notNull(), message: json().$type<ModelMessage>().notNull(), createdAt: created },
  (t) => [primaryKey({ columns: [t.threadId, t.seq] })],
);

/** What the model wrote down about the beginning of a long conversation. The conversation itself stays as it is. */
export const notes = pgTable(
  "notes",
  { threadId: thread, seq: integer().notNull(), text: text().notNull(), createdAt: created },
  (t) => [primaryKey({ columns: [t.threadId, t.seq] })],
);

/** One answer being made: as many calls of the model as it takes. */
export const runs = pgTable(
  "runs",
  {
    id: uuid().primaryKey(),
    threadId: thread,
    userId: owner,
    /** The question is this entry. */
    seq: integer().notNull(),
    status: text().$type<Status>().default("working").notNull(),
    /** Somebody pressed stop. Whoever makes the answer looks here a few times a second. */
    stop: boolean().default(false).notNull(),
    /** The last sign of life. */
    beat: timestamp({ withTimezone: true, precision: 3 }).defaultNow().notNull(),
    createdAt: created,
  },
  (t) => [
    index().on(t.userId),
    index().on(t.threadId, t.seq),
    // One answer at a time, however many tabs ask.
    uniqueIndex("one_answer")
      .on(t.threadId)
      .where(sql`${t.status} = 'working'`),
  ],
);

/** The answer as it appears, for a page that was opened again or another device. */
export const pieces = pgTable(
  "run_pieces",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    seq: integer().notNull(),
    parts: json().$type<Part[]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.seq] })],
);
