import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { forLog } from "../../lib/log.server.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import type * as all from "../../server/jobs.ts";
import { jobs } from "./tables.server.ts";

/** `Data` is what `later` has to give. A job that was planned before a release is done after it, so what you add there
 * later has a `?`. */
export interface Job<Data = unknown> {
  id: string;
  data: Data;
  /** Gives up after 50 seconds. Hand it to `fetch`. */
  signal: AbortSignal;
}
/** What each kind does. After a minute another server may take the job over, so work has less than that.
 * `again`: an agent may start it again without asking anybody, see ops.md. Say so only where it harms nobody when it
 * happens twice, or days later: sendReport.again = true. */
export type Work = Record<string, ((job: Job<never>, db: Db) => Promise<void>) & { again?: boolean }>;
type DataOf<Does> = Does extends (job: Job<infer Data>, ...rest: never[]) => unknown ? Kept<Data> : never;
/** It is kept as JSON, and a Date would come back as text. */
type Kept<T> = T extends Date ? never : T extends object ? { [Key in keyof T]: Kept<T[Key]> } : T;

/** Call it with the transaction of the change that needs it. Without `at` it is due now, by the clock of the database. */
export function later<Kind extends keyof typeof all>(
  db: Db,
  kind: Kind,
  data: DataOf<(typeof all)[Kind]>,
  { at, days = 3 }: { at?: Date; days?: number } = {},
) {
  const due = at ? sql`${at.toISOString()}::timestamptz` : sql`now()`;
  return db.insert(jobs).values({ kind, data, due, runAt: due, until: sql`${due} + interval '1 day' * ${days}` });
}

/** Takes the next job that is due. Several servers can ask at once, each gets another one. It only takes what this
 * version can do: while a new one starts, the old one leaves the new kinds alone. */
async function take(db: Db, kinds: string[]) {
  const next = db
    .select({ id: jobs.id })
    .from(jobs)
    .where(
      and(
        lte(jobs.runAt, sql`now()`),
        or(isNull(jobs.busyUntil), lte(jobs.busyUntil, sql`now()`)),
        inArray(jobs.kind, kinds),
      ),
    )
    .orderBy(asc(jobs.runAt))
    .limit(1)
    .for("update", { skipLocked: true });
  // A job that takes its server down every time waits longer each time.
  const free = sql`now() + interval '1 minute' * (${jobs.tries} + 1)`;
  const [job] = await db
    .update(jobs)
    // `runAt` too, so a job that takes its server down goes behind the others.
    .set({ tries: sql`${jobs.tries} + 1`, runAt: free, busyUntil: free })
    .where(eq(jobs.id, sql`(${next})`))
    .returning({ id: jobs.id, kind: jobs.kind, data: jobs.data, tries: jobs.tries, over: sql<boolean>`until < now()` });
  return job;
}

/** The next try comes after 1, 2, 4 … minutes, at most after eight and a half hours. After `until` there is none. */
function failed(db: Db, { id, tries }: { id: string; tries: number }, error: string) {
  const next = sql`now() + interval '1 minute' * power(2, least(${tries}::int, 10) - 1)`;
  return db
    .update(jobs)
    .set({
      error,
      busyUntil: null,
      runAt: sql`case when ${next} < ${jobs.until} then ${next} end`,
      told: sql`${jobs.told} and ${next} < ${jobs.until}`,
    })
    .where(and(eq(jobs.id, id), eq(jobs.tries, tries)));
}

/** Runs what is due, one after the other, until nothing is left or the time is up. Says how many it finished. */
export async function runJobs(db: Db, work: Work, seconds = 40) {
  const end = Date.now() + seconds * 1000;
  let done = 0;
  while (Date.now() < end) {
    const job = await take(db, Object.keys(work));
    if (!job) break;
    const signal = AbortSignal.timeout(50_000);
    try {
      if (job.over && job.tries > 1) throw new Error("It never came to an end");
      await Promise.race([
        work[job.kind]!({ ...job, data: job.data as never, signal }, db),
        new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("It took too long")))),
      ]);
      // Somebody else may have it by now. Then it is theirs.
      const mine = and(eq(jobs.id, job.id), eq(jobs.tries, job.tries));
      done += (await db.delete(jobs).where(mine).returning({ id: jobs.id })).length;
    } catch (error) {
      // "WHO what:" in front says that this has an alarm of its own. Whoever counts errors leaves it out.
      console.error(`JOB ${job.kind}:`, error);
      await failed(db, job, String(forLog(error)).slice(0, 500));
    }
  }
  return done;
}

/** 15 minutes late, or nobody tries it again. */
export const LATE = or(isNull(jobs.runAt), lte(jobs.due, sql`now() - interval '15 minutes'`));

/** How many jobs are 15 minutes late or were given up. */
export const lateJobs = (db: Db) => db.$count(jobs, LATE);

const WHERE = 'Look into the table "jobs".';

/** Says once for each job that it is late, and once more when nobody tries it again. When this can't be said, the next
 * call says it. */
export const tellLate = (db: Db, tell: (text: string, tx: Tx) => Promise<void>) =>
  db.transaction(async (tx) => {
    const late = await tx
      .update(jobs)
      .set({ told: true })
      .where(and(eq(jobs.told, false), LATE))
      .returning({ kind: jobs.kind, runAt: jobs.runAt });
    const count = (list: typeof late) => `${list.length} (${[...new Set(list.map((job) => job.kind))].join(", ")})`;
    const gone = late.filter((job) => !job.runAt);
    const waiting = late.filter((job) => job.runAt);
    if (waiting.length) await tell(`Jobs that are 15 minutes late: ${count(waiting)}. They are still being tried.`, tx);
    if (gone.length) await tell(`Jobs that nobody tries any more: ${count(gone)}. ${WHERE}`, tx);
  });
