import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import type { Locale } from "../../words/locales.ts";

const moment = { withTimezone: true, precision: 3 } as const;

/** Who comes, and when. That nobody else gets the time is the work of features/holds, under the same id. */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid().primaryKey().defaultRandom(),
    offer: text().notNull(),
    /** Asked: it waits for your yes, and nobody else gets the time until then. */
    state: text({ enum: ["asked", "booked", "cancelled"] }).notNull(),
    starts: timestamp(moment).notNull(),
    ends: timestamp(moment).notNull(),
    /** Asked: your answer has to come by then, or the time is free again. */
    until: timestamp(moment),
    /** Counts the changes. A calendar takes the higher number, and a mail about an older one is not sent any more. */
    version: integer().default(0).notNull(),
    name: text().notNull(),
    email: text().notNull(),
    note: text().notNull(),
    /** The language of the page where it was made. The mails to the guest are in the same one. */
    locale: text().$type<Locale>().notNull(),
    /** A hash of what was sent, to know the same request when it comes again. */
    sent: text().notNull(),
    createdAt: created,
  },
  (t) => [index().on(t.ends)],
);

/** Times that staff have closed. Each holds its thing under its own id. */
export const closings = pgTable("closings", {
  id: uuid().primaryKey().defaultRandom(),
  key: text().notNull(),
  starts: timestamp(moment).notNull(),
  ends: timestamp(moment).notNull(),
});
export type Booking = typeof bookings.$inferSelect;
