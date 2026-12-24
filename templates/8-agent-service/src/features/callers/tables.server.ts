import { doublePrecision, json, pgTable, text } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** read: see its tasks. work: start, steer and stop them. answer: say yes. for: ask in the name of others. */
export const RIGHTS = ["read", "work", "answer", "for"] as const;
export type Right = (typeof RIGHTS)[number];

/** Who may ask. A program that calls us has a key, of which only the hash is here. */
export const callers = pgTable("callers", {
  name: text().primaryKey(),
  /** Empty when its key was taken away. Its tasks stay. */
  hash: text().unique(),
  may: json().$type<Right[]>().notNull(),
  /** For models, on one day. */
  dollars: doublePrecision().notNull(),
  createdAt: created,
});
