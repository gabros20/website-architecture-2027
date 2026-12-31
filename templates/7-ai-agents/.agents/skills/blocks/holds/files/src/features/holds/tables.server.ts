import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const moment = { withTimezone: true, precision: 3 } as const;

/** What only one can have at a time: "person:anna", "room:2", "tool:drill". `hold` makes the row when it needs it. */
export const things = pgTable("things", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  key: text().notNull().unique(),
  /** How many of it there are. */
  units: integer().notNull(),
});

/**
 * Who has what, and when. The rule "one_at_a_time" in the migration refuses two rows that overlap, however many people
 * click at once. Drizzle has no word for such a rule, so it isn't written here.
 */
export const claims = pgTable(
  "claims",
  {
    thingId: integer("thing_id")
      .notNull()
      .references(() => things.id),
    /** Which one of several: 1, 2, 3 … */
    unit: integer().notNull(),
    /** Whoever holds it: the id of a booking, a loan, an order. This table doesn't know which. */
    holder: uuid().notNull(),
    starts: timestamp(moment).notNull(),
    /** The first moment that is free again. */
    ends: timestamp(moment).notNull(),
    /** So long it is kept while somebody pays or answers. Null: for good. */
    until: timestamp(moment),
  },
  (t) => [index().on(t.holder), index().on(t.ends), index().on(t.thingId, t.until)],
);
