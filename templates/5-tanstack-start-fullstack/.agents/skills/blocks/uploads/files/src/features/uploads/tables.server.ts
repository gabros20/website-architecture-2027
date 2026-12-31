import { sql } from "drizzle-orm";
import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** Every file that is in the store or may be: the row comes before the upload and goes after the file. So nothing lies
 * there that nobody knows of. */
export const uploads = pgTable(
  "uploads",
  {
    /** Its name in the store: new/<id> while it arrives, kept/<id> from then on. */
    id: uuid().primaryKey().defaultRandom(),
    /** user:… or team:…. No reference: when the account goes, somebody still has to delete the file. */
    owner: text().notNull(),
    /** What the person calls it. Only ever text. */
    name: text().notNull(),
    type: text().notNull(),
    size: integer().notNull(),
    state: text({ enum: ["new", "kept", "gone"] })
      .default("new")
      .notNull(),
    /** When something has to be deleted in the store. Null: nothing. */
    due: timestamp({ withTimezone: true, precision: 3 }).default(sql`now() + interval '1 day'`),
    createdAt: created,
  },
  (t) => [index().on(t.owner, t.createdAt), index().on(t.due)],
);
