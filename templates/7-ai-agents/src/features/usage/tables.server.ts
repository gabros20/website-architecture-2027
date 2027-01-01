import { bigint, boolean, index, integer, json, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

/** Money in billionths of a dollar. Whole numbers, so sums are exact. */
const money = (name?: string) => (name ? bigint(name, { mode: "number" }) : bigint({ mode: "number" })).notNull();
/** What a call was for, next to answering. */
export type Task = "notes" | "review" | "picture" | "search" | "voice" | "call";

/** What the books can be sorted by when the task and the person are gone, such as the agent and who sent the task. */
export type Labels = Record<string, string>;

/** One row for each call of a model. Nothing here is ever changed: a correction is a new row. It has no words of
 * anybody, so it stays when a person is deleted: the money was spent all the same. */
export const usage = pgTable(
  "usage",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** What it was for, such as the id of an answer. */
    about: uuid(),
    model: text().notNull(),
    fresh: integer().notNull(),
    cached: integer().notNull(),
    written: integer().notNull(),
    output: integer().notNull(),
    /** So much of the output was thinking. Empty when nobody says. */
    reasoning: integer(),
    cost: money(),
    /** So much of the cost is a guess, on the safe side: the call broke off, and nobody said how long it was. */
    guessed: money().default(0),
    /** The provider said what it cost. Otherwise it comes from the price list. */
    reported: boolean().notNull(),
    /** Empty for a step of an answer. */
    task: text().$type<Task>(),
    labels: json().$type<Labels>(),
    startedAt: timestamp("started_at", { withTimezone: true, precision: 3 }),
    /** Milliseconds until its first word. */
    first: integer(),
    /** Nobody answered, or the answer broke off. */
    failed: boolean().default(false).notNull(),
    /** This is also when it ended. */
    createdAt: created,
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.about)],
);

/** What is known about a call before it is made. */
export type Noted = Pick<typeof usage.$inferInsert, "model" | "about" | "task" | "labels">;

/** How much of a limit is gone: five hours, a week, one answer. The limit itself is in the code, so a new one counts at once. */
export const windows = pgTable(
  "usage_windows",
  {
    key: text().primaryKey(),
    /** Whose it is. Empty for a limit that everybody shares. */
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    used: money().default(0),
    /** So much of `used` is a guess. */
    guessed: money().default(0),
    /** Put aside for calls that are still running. */
    held: money().default(0),
    startedAt: timestamp("started_at", { withTimezone: true, precision: 3 }).notNull(),
    /** Empty when it never starts again. */
    endsAt: timestamp("ends_at", { withTimezone: true, precision: 3 }),
  },
  (t) => [index().on(t.userId)],
);

/** Money put aside for one call. The row goes away when the real cost is known. */
export const holds = pgTable(
  "usage_holds",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Empty once the account is deleted. The row stays, or its money would block a shared limit until that starts again. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    amount: money(),
    /** For the row in the books when the call never comes back. */
    call: json().$type<Noted>(),
    lines: json().$type<{ key: string; startedAt: string }[]>().notNull(),
    /** After this the call is lost, and we count it as spent: the provider probably did. */
    until: timestamp({ withTimezone: true, precision: 3 }).notNull(),
    spent: boolean().default(false).notNull(),
  },
  (t) => [index().on(t.userId, t.until)],
);
