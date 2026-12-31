import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** Nothing here points at an account, so a line outlives everybody in it. */
export const history = pgTable(
  "history",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Who did it: user:…, or the name of a service. */
    who: text().notNull(),
    /** One word of the code, such as "suspend". */
    did: text().notNull(),
    /** Whom or what it was about: user:…, order:… */
    about: text().notNull(),
    more: jsonb().$type<Record<string, string | number | boolean>>(),
    createdAt: created,
  },
  (t) => [index().on(t.about, t.createdAt)],
);
