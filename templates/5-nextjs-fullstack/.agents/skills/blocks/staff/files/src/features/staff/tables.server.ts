import { pgTable, text } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import type { Reason } from "./input.ts";

/** The id of the account. One row for each person at most. */
const person = () =>
  text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" });

export const staff = pgTable("staff", { id: person(), createdAt: created });

export const suspensions = pgTable("suspensions", {
  id: person(),
  reason: text().$type<Reason>().notNull(),
  createdAt: created,
});
