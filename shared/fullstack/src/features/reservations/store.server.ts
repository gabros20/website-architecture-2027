import { and, asc, eq, gte, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { bookedDays, reservations, tools } from "../../server/schema.ts";
import { daysOf, type NewReservation } from "./reservation.ts";

/** Postgres code 23505: a row with this key exists. Drizzle puts the original error in `cause`. */
const isTaken = (error: unknown): boolean =>
  error instanceof Error && ((error as { code?: string }).code === "23505" || isTaken(error.cause));

/** Books the days, or returns null when one of them is taken. All or nothing. */
export async function reserve(db: Db, userId: string, { toolId, from, days }: NewReservation) {
  try {
    return await db.transaction(async (tx) => {
      const [made] = await tx.insert(reservations).values({ toolId, userId, from, days }).returning();
      const reservationId = made!.id;
      await tx.insert(bookedDays).values(daysOf(from, days).map((day) => ({ toolId, day, reservationId })));
      return made!;
    });
  } catch (error) {
    if (isTaken(error)) return null;
    throw error;
  }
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
    .where(and(eq(reservations.userId, userId), sql`${reservations.from} + ${reservations.days} > ${day}::date`))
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
