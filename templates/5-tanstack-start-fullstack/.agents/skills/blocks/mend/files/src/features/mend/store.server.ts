import { and, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as all from "../../server/jobs.ts";
import { note } from "../history/store.server.ts";
import { LATE, type Work } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { asStaff } from "../staff/store.server.ts";

const isInTrouble = or(isNotNull(jobs.error), LATE);

/** It does no harm when it happens twice. For all others look first whether it is done already, at Stripe for example. */
const isHarmless = (kind: string) => Object.hasOwn(all, kind) && !!(all as Work)[kind]!.again;

/** The jobs that failed, that are late, and that nobody tries any more. Empty for everybody who isn't staff. */
export async function jobsInTrouble(db: Db, staffId: string) {
  const rows = await db
    .select({
      id: jobs.id,
      kind: jobs.kind,
      data: jobs.data,
      due: jobs.due,
      /** Null: nobody tries it any more. */
      runAt: jobs.runAt,
      tries: jobs.tries,
      error: jobs.error,
    })
    .from(jobs)
    .where(and(isInTrouble, asStaff(db, staffId)))
    .orderBy(sql`${jobs.runAt} is not null`, jobs.due)
    .limit(100);
  // What is in it can be anything. The page shows it as text.
  return rows.map((row) => ({ ...row, data: JSON.stringify(row.data, null, 2), isHarmless: isHarmless(row.kind) }));
}

/** The job on the page of this person. `tries` is what they saw: when somebody tried it since, they decide again. */
interface Seen {
  id: string;
  tries: number;
}
const theirs = (db: Db, staffId: string, { id, tries }: Seen) =>
  and(
    eq(jobs.id, id),
    eq(jobs.tries, tries),
    or(isNull(jobs.busyUntil), lte(jobs.busyUntil, sql`now()`)),
    isInTrouble,
    asStaff(db, staffId),
  );

/** Now, and if it fails for three more days. False when somebody else was faster, or a server is at it. */
export const tryAgain = (db: Db, staffId: string, seen: Seen) =>
  db.transaction(async (tx) => {
    const [job] = await tx
      .update(jobs)
      .set({ runAt: sql`now()`, until: sql`greatest(${jobs.until}, now() + interval '3 days')`, told: false })
      .where(theirs(tx, staffId, seen))
      .returning({ kind: jobs.kind });
    if (!job) return false;
    await note(tx, { who: `user:${staffId}`, did: "try job again", about: `job:${seen.id}`, more: job });
    return true;
  });

/** It is done already, or nobody needs it any more. Then it is gone, and the history says which kind it was. What was in
 * it and why it failed can name a person, so neither goes there. */
export const letGo = (db: Db, staffId: string, seen: Seen) =>
  db.transaction(async (tx) => {
    const [job] = await tx
      .delete(jobs)
      .where(theirs(tx, staffId, seen))
      .returning({ kind: jobs.kind });
    if (!job) return false;
    await note(tx, { who: `user:${staffId}`, did: "let job go", about: `job:${seen.id}`, more: job });
    return true;
  });
