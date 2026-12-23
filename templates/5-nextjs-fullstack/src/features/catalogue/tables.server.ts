import { integer, pgTable, real, text } from "drizzle-orm/pg-core";

export const tools = pgTable("tools", {
  id: text().primaryKey(),
  name: text().notNull(),
  group: text().notNull(),
  day: integer().notNull(),
  deposit: integer().notNull(),
  weight: real().notNull(),
  note: text().notNull(),
});
