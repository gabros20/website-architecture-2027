import { and, count, eq } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { bookedDays, reservations, tools, user } from "../../server/schema.ts";
import { addDays } from "../reservations/reservation.ts";
import { reserve } from "../reservations/store.server.ts";

/** What goes wrong when the code checks first. Everybody reads "free" before anybody has written. Never do this. */
async function checkFirst(db: Db, userId: string, toolId: string, day: string) {
  const taken = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(and(eq(reservations.toolId, toolId), eq(reservations.from, day)));
  if (taken.length) return null;
  const [made] = await db.insert(reservations).values({ toolId, userId, from: day, days: 1 }).returning();
  return made!;
}

/** The others are told that the day is taken. Any other problem is a real one. */
const tooLate = (error: unknown) => {
  if (error instanceof Expected) return null;
  throw error;
};

export interface Run {
  /** In the order they clicked: did this person get the day? */
  won: boolean[];
  ms: number;
}

/**
 * Lets `people` book one machine for one day at the same moment, first with a check in the code, then with the
 * key in the database. It uses the real tables, a day long gone and a person who is deleted at the end.
 */
export async function runRace(db: Db, people: number): Promise<{ checked: Run; keyed: Run }> {
  const userId = `race-${crypto.randomUUID()}`;
  const [tool] = await db.select({ id: tools.id }).from(tools).limit(1);
  const toolId = tool!.id;
  const day = addDays("1900-01-01", Math.floor(Math.random() * 36_000));
  const all = async (book: () => Promise<object | null>): Promise<Run> => {
    const start = performance.now();
    const made = await Promise.all(Array.from({ length: people }, book));
    return { won: made.map((row) => row !== null), ms: Math.round(performance.now() - start) };
  };

  await db.insert(user).values({ id: userId, name: "Race", email: `${userId}@example.invalid` });
  try {
    const checked = await all(() => checkFirst(db, userId, toolId, day));
    const keyed = await all(() => reserve(db, userId, { toolId, from: day, days: 1 }).catch(tooLate));
    const [rows] = await db
      .select({ booked: count() })
      .from(bookedDays)
      .where(and(eq(bookedDays.toolId, toolId), eq(bookedDays.day, day)));
    if (rows!.booked !== 1) throw new Error(`The day was booked ${rows!.booked} times`);
    return { checked, keyed };
  } finally {
    await db.delete(reservations).where(eq(reservations.userId, userId));
    await db.delete(user).where(eq(user.id, userId));
  }
}
