import { bigserial, index, integer, json, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import type { By } from "../chat/part.ts";
import { runs } from "../chat/tables.server.ts";

const run = uuid("run_id")
  .notNull()
  .references(() => runs.id, { onDelete: "cascade" });

/**
 * asked: a person has to say yes. ready: it may run. running: it started, and may have happened. away: helpers work
 * on it. done, failed, refused: there is an answer for the model. unknown: the server stopped in the middle, and running it again could do
 * it twice.
 */
export type OperationStatus = "asked" | "ready" | "running" | "away" | "done" | "failed" | "refused" | "unknown";

/** One call of a tool. It is here before anything happens, so a crash never hides what may have happened. */
export const operations = pgTable(
  "operations",
  {
    runId: run,
    /** The number the model gave its call. */
    callId: text("call_id").notNull(),
    tool: text().notNull(),
    /** Exactly this runs, and exactly this is what the person said yes to. */
    input: json().notNull(),
    status: text().$type<OperationStatus>().notNull(),
    /** The tool as the person saw it, as a hash. Their yes is for that one, and without it there is none. */
    shape: text(),
    /** What the model hears. */
    result: text(),
    /** A yes is only worth something until then. */
    expiresAt: timestamp("expires_at", { withTimezone: true, precision: 3 }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true, precision: 3 }),
    /** Which turn of the run started it. */
    lease: integer(),
    createdAt: created,
    startedAt: timestamp("started_at", { withTimezone: true, precision: 3 }),
    endedAt: timestamp("ended_at", { withTimezone: true, precision: 3 }),
  },
  (t) => [primaryKey({ columns: [t.runId, t.callId] })],
);

/** "Don't ask me about this tool any more." For 90 days, and only as long as it is the tool that the person saw. */
export const rules = pgTable(
  "rules",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tool: text().notNull(),
    /** As in `operations`. */
    shape: text(),
    createdAt: created,
  },
  (t) => [primaryKey({ columns: [t.userId, t.tool] })],
);

/** What the person writes while a run is working. It joins before the next step. */
export const inbox = pgTable(
  "inbox",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    runId: run,
    text: text().notNull(),
    by: text().$type<By>(),
    createdAt: created,
  },
  (t) => [index().on(t.runId)],
);
