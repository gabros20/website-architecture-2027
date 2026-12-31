import { createHash, timingSafeEqual } from "node:crypto";
import { and, lt, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Db } from "../../server/db.server.ts";
import { lateJobs, runJobs, type Work } from "./store.server.ts";

/** `only`: what else has to be true. */
type Keep = Record<string, { column: PgColumn; days: number; only?: SQL }>;
/** With `tx`, an agent may look first, when there is one. Without, a person hears it at once. */
export type Tell = (text: string, tx?: Db) => Promise<void>;
/** Something the clock looks after each time, see server/rounds.ts. It comes every five seconds, on several servers at
 * once, so it is one cheap query when there is nothing to do. */
export type Round = (db: Db, tell: Tell) => Promise<unknown>;

/** Deletes what is too old, see server/keep.ts. */
export async function forget(db: Db, keep: Keep) {
  for (const { column, days, only } of Object.values(keep))
    await db.delete(column.table).where(and(lt(column, sql`now() - interval '1 day' * ${days}`), only));
}

/** The clock comes every five seconds, and what is kept for days needs no look that often. Each server counts for
 * itself: two that delete the same thing do no harm. */
let nextForget = 0;
async function forgetHourly(db: Db, keep: Keep) {
  if (Date.now() < nextForget) return;
  await forget(db, keep);
  nextForget = Date.now() + 3_600_000;
}

const hash = (text: string) => createHash("sha256").update(text).digest();
/** Whether a request carries "Authorization: Bearer <secret>". Without a secret nobody has it. */
export const hasSecret = (request: Request, secret: string | undefined) =>
  !!secret && timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`));

interface Options {
  db: Db;
  secret: string | undefined;
  work: Work;
  keep: Keep;
  rounds: Record<string, Round>;
  tell: Tell;
}

/** For whoever wakes the jobs up: this server, a schedule of the host, a service that watches the site. It sends
 * "Authorization: Bearer <secret>", and gets 503 while a job is late. Several may call at once. */
export async function answerClock(request: Request, { db, secret, work, keep, rounds, tell }: Options) {
  if (!hasSecret(request, secret)) return new Response(null, { status: 401 });
  const done = await runJobs(db, work);
  // One that fails doesn't stop the others.
  await forgetHourly(db, keep).catch((error: unknown) => console.error(error));
  for (const round of Object.values(rounds)) await round(db, tell).catch((error: unknown) => console.error(error));
  const late = await lateJobs(db);
  return Response.json({ done, late }, { status: late ? 503 : 200 });
}
