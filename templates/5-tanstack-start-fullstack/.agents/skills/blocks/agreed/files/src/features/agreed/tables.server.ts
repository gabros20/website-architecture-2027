import { sql } from "drizzle-orm";
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });

export const agreed = pgTable(
  "agreed",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** A name: user:…, or mail:… with a hash. */
    owner: text().notNull(),
    what: text().notNull(),
    /** What stood beside the box, as they saw it. */
    words: text().notNull(),
    at: time("at").defaultNow().notNull(),
    takenBack: time("taken_back"),
  },
  (t) => [
    uniqueIndex("agreed_once")
      .on(t.owner, t.what)
      .where(sql`${t.takenBack} is null`),
    index().on(t.owner),
  ],
);
