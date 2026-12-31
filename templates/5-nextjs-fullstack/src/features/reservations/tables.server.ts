import { date, index, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";
import { tools } from "../catalogue/tables.server.ts";

export const reservations = pgTable(
  "reservations",
  {
    id: uuid().primaryKey().defaultRandom(),
    toolId: text("tool_id")
      .notNull()
      .references(() => tools.id),
    // No cascade: a machine that is out must not lose its person. `letGo` clears the rest before an account goes.
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    from: date("from_day").notNull(),
    days: integer().notNull(),
    createdAt: created,
  },
  (t) => [index().on(t.userId), index().on(t.toolId)],
);

/** One row per tool and day. The primary key makes a double booking impossible, however many people click at once. */
export const bookedDays = pgTable(
  "booked_days",
  {
    toolId: text("tool_id")
      .notNull()
      .references(() => tools.id),
    day: date().notNull(),
    reservationId: uuid("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.toolId, t.day] }), index().on(t.reservationId)],
);
