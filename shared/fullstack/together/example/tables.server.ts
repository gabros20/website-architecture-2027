// What the examples in the guides call the reader's own tables. Only scripts/examples.ts uses this.
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const id = uuid().primaryKey().defaultRandom();
const moment = () => timestamp({ withTimezone: true });
export const lessons = pgTable("lessons", { id, title: text().notNull() });
export const loans = pgTable("loans", {
  id,
  toolId: text().notNull(),
  userId: text().notNull(),
  starts: moment().notNull(),
  ends: moment().notNull(),
});
export const notes = pgTable("notes", {
  id,
  userId: text().notNull(),
  text: text().notNull(),
  createdAt: moment().notNull().defaultNow(),
});
export const orders = pgTable("orders", { id, paidAt: moment(), sentAt: moment() });
