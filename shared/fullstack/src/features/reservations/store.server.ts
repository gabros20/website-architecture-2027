import { and, asc, count, eq, gte, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { tools } from "../catalogue/tables.server.ts";
import { daysOf, MOST_AT_ONCE, type NewReservation, today } from "./reservation.ts";
import { bookedDays, reservations } from "./tables.server.ts";

const notOverOn = (day: string) => sql`${reservations.from} + ${reservations.days} > ${day}::date`;

/** Books the days, all or nothing. Each day is one row with a key, so the database decides who was first. */
export function reserve(db: Db, userId: string, { toolId, from, days }: NewReservation) {
  return db.transaction(async (tx) => {
    const [made] = await tx.insert(reservations).values({ toolId, userId, from, days }).returning();
    const wanted = daysOf(from, days).map((day) => ({ toolId, day, reservationId: made!.id }));
    const free = await tx.insert(bookedDays).values(wanted).onConflictDoNothing().returning({ day: bookedDays.day });
    // An error takes back everything this transaction wrote.
    if (free.length < wanted.length) throw new Expected("daysTaken");
    // Counted after this one is in, and one at a time for each person. Clicks at the same moment can't slip past.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");
    const [mine] = await tx
      .select({ n: count() })
      .from(reservations)
      .where(and(eq(reservations.userId, userId), notOverOn(today())));
    if (mine!.n > MOST_AT_ONCE) throw new Expected("tooManyBookings");
    return made!;
  });
}

/** Everything that is not over on this day, so a loan stays on the list until the machine is back. */
export const reservationsOf = (db: Db, userId: string, day: string) =>
  db
    .select({
      id: reservations.id,
      toolId: reservations.toolId,
      tool: tools.name,
      from: reservations.from,
      days: reservations.days,
    })
    .from(reservations)
    .innerJoin(tools, eq(tools.id, reservations.toolId))
    .where(and(eq(reservations.userId, userId), notOverOn(day)))
    .orderBy(asc(reservations.from));

/** Removes a reservation of this user and frees its days. Somebody else's is left alone. */
export async function cancel(db: Db, userId: string, id: string) {
  const gone = await db
    .delete(reservations)
    .where(and(eq(reservations.id, id), eq(reservations.userId, userId)))
    .returning({ id: reservations.id });
  return gone.length === 1;
}

export async function takenDays(db: Db, toolId: string, from: string) {
  const rows = await db
    .select({ day: bookedDays.day })
    .from(bookedDays)
    .where(and(eq(bookedDays.toolId, toolId), gte(bookedDays.day, from)));
  return rows.map((row) => row.day);
}
