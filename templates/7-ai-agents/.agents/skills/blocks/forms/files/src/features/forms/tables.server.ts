import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** "contact", or "acme.contact" for a form of the site "acme". */
    form: text().notNull(),
    fields: jsonb().$type<Record<string, string>>().notNull(),
    /** The language of the page it came from. The mail about it is in the same one. */
    locale: text().notNull(),
    /** On the shelf, and why. Null: it went on by mail. */
    shelf: text({ enum: ["trap", "elsewhere", "links", "flood"] }),
    /** The same form with the same words on the same day. A second click doesn't make a second message. */
    once: text().notNull().unique(),
    createdAt: created,
    /** Then it is deleted. */
    until: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    // The two lists of the inbox, each with its newest first.
    index("messages_shelf")
      .on(t.createdAt, t.id)
      .where(sql`${t.shelf} is not null`),
    index("messages_arrived")
      .on(t.createdAt, t.id)
      .where(sql`${t.shelf} is null`),
    index().on(t.until),
  ],
);
