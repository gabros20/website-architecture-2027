import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const moment = { withTimezone: true, precision: 3 } as const;

export const jobs = pgTable(
  "jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text().notNull(),
    data: jsonb().notNull(),
    /** When it is wanted. */
    due: timestamp(moment).defaultNow().notNull(),
    /** The next try. Null: nobody tries it again. */
    runAt: timestamp("run_at", moment).defaultNow(),
    /** Somebody works on it. After this moment another server may take it over. */
    busyUntil: timestamp("busy_until", moment),
    /** So long it is tried. After that it stays here for you to look at. */
    until: timestamp(moment).notNull(),
    tries: integer().default(0).notNull(),
    /** What went wrong last time. */
    error: text(),
    /** Somebody knows that it is late. */
    told: boolean().default(false).notNull(),
  },
  (t) => [index().on(t.runAt), index().on(t.due)],
);
