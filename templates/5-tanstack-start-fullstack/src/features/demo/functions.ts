import { createServerFn } from "@tanstack/react-start";
import { count, gte } from "drizzle-orm";
import { getDb } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { reservations, tools } from "../../server/schema.ts";
import { today } from "../reservations/reservation.ts";
import { code } from "./code.server.ts";
import { runRace } from "./race.server.ts";

/** What the page says about itself: figures from the database and the code it quotes. */
export const explain = createServerFn().handler(async () => {
  const db = await getDb();
  const [[machines], [booked]] = await Promise.all([
    db.select({ n: count() }).from(tools),
    db.select({ n: count() }).from(reservations).where(gte(reservations.from, today())),
  ]);
  return {
    machines: machines!.n,
    booked: booked!.n,
    database: env().DATABASE_URL.startsWith("pglite:") ? "Postgres inside this server" : "Postgres",
    code,
  };
});

let running: ReturnType<typeof runRace> | undefined;

/** Anyone can press the button, so everybody who presses it during a run gets the result of that run. */
export const race = createServerFn({ method: "POST" }).handler(async () => {
  running ??= getDb()
    .then((db) => runRace(db, 50))
    .finally(() => setTimeout(() => (running = undefined), 1000));
  return running;
});
