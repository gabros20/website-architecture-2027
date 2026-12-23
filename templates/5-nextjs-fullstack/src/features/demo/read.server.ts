import "server-only";
import { count, gte } from "drizzle-orm";
import { getDb } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { reservations, tools } from "../../server/schema.ts";
import { today } from "../reservations/reservation.ts";

/** What the page says about itself, from the database. */
export async function explain() {
  const db = await getDb();
  const [[machines], [booked]] = await Promise.all([
    db.select({ n: count() }).from(tools),
    db.select({ n: count() }).from(reservations).where(gte(reservations.from, today())),
  ]);
  return { machines: machines!.n, booked: booked!.n, embedded: env().DATABASE_URL.startsWith("pglite:") };
}
