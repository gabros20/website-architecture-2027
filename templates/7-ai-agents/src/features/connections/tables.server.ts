import { boolean, json, pgTable, primaryKey, text, unique, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import type { Mode } from "./connection.ts";

/** A service of a person that offers tools, over MCP. */
export const connections = pgTable(
  "connections",
  {
    id: uuid().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Short, from the address. The tools of the service begin with it. */
    name: text().notNull(),
    url: text().notNull(),
    /** signIn: the person has to log in there, for the first time or again. */
    status: text().$type<"ready" | "signIn">().notNull(),
    /** Keys and logins, sealed. Never for the browser or the model. */
    secret: text().notNull(),
    createdAt: created,
  },
  (t) => [unique().on(t.userId, t.name)],
);

/** What a service offers, exactly as it was when the person looked at it. */
export const connectionTools = pgTable(
  "connection_tools",
  {
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    /** What the service calls it. */
    name: text().notNull(),
    /** What the model calls it. */
    call: text().notNull(),
    about: text().notNull(),
    input: json().$type<Record<string, unknown>>().notNull(),
    /** The service says it only reads. We show it, and decide nothing by it. */
    reads: boolean().notNull(),
    mode: text().$type<Mode>().notNull(),
    /** The service changed it since. It is off until the person has looked again. */
    changed: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.connectionId, t.name] })],
);
