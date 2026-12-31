import { type SQL, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** What comes out of a source has its name before a slash. The two indexes below find all of it by this. */
export const root = (source: AnyPgColumn | SQL | string) => sql<string>`split_part(${source}, '/', 1)`;

const time = (name: string) => timestamp(name, { withTimezone: true });

/** Rights for a time. A break is two rows, so what was true on a day in the past can still be seen. */
export const access = pgTable(
  "access",
  {
    /** Where it came from: stripe:sub_123, trial:…, staff:anna/sorry. */
    source: text().notNull(),
    /** A name: user:…, team:…, code:…, everyone. */
    owner: text().notNull(),
    what: text().notNull(),
    starts: time("starts").defaultNow().notNull(),
    /** Null: for good. */
    ends: time("ends"),
    /** Why it ended before its time. */
    why: text(),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.what, t.starts] }),
    index().on(t.owner, t.what),
    index("access_root").on(root(t.source)),
  ],
);

/** Rights that are counted. `used` can be more than `amount`, after somebody changed to a smaller plan. */
export const credits = pgTable(
  "credits",
  {
    source: text().notNull(),
    owner: text().notNull(),
    kind: text().notNull(),
    amount: integer().notNull(),
    used: integer().default(0).notNull(),
    starts: time("starts").defaultNow().notNull(),
    ends: time("ends"),
    /** Why they ended before their time. */
    why: text(),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.kind] }),
    index().on(t.owner, t.kind),
    index("credits_root").on(root(t.source)),
    check("credits_count", sql`${t.amount} >= 0 and ${t.used} >= 0`),
  ],
);

/** Everything that credits were taken for, once each. So a second click takes nothing, whatever it names. */
export const spent = pgTable("spent", { id: uuid().primaryKey(), kind: text().notNull(), createdAt: created });

/** Where they were taken from, so that they can go back there. */
export const taken = pgTable(
  "taken",
  {
    id: uuid()
      .notNull()
      .references(() => spent.id, { onDelete: "cascade" }),
    source: text().notNull(),
    amount: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.id, t.source] }),
    index().on(t.source),
    check("taken_something", sql`${t.amount} > 0`),
  ],
);
