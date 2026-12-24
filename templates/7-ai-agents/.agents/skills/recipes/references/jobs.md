# Work after the answer

Mail after a booking, imports, reports, calls to a slow service, a reminder tomorrow at nine. A table in your own database does this well up to many thousand jobs an hour, and it can't disagree with your data.

- **Add the job in the same transaction as the change.** Then there is never one without the other.
- **A job can run twice**: when a server stops in the middle, another one takes it after its time is up. Give `job.id` to the other service as the idempotency key.
- One job is one small thing. A thousand mails are a thousand jobs.
- Somebody has to wake it up every minute. On Vercel that is a cron in `vercel.json` (`{ "crons": [{ "path": "/api/jobs", "schedule": "* * * * *" }] }`, once a day on the free plan), which sends `CRON_SECRET` by itself. On your own server add a small service to `deploy/compose.yml` that calls the address in a loop.

```ts title="src/features/jobs/tables.server.ts"
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

export const jobs = pgTable(
  "jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text().notNull(),
    data: jsonb().notNull(),
    /** Due from this moment. While it runs, this is when another server may take it over. */
    runAt: timestamp("run_at", { withTimezone: true }).defaultNow().notNull(),
    tries: integer().default(0).notNull(),
    createdAt: created,
  },
  (t) => [index().on(t.runAt)],
);
```

```ts title="src/features/jobs/store.server.ts"
import { createHash, timingSafeEqual } from "node:crypto";
import { and, asc, eq, lt, lte, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { jobs } from "./tables.server.ts";

/** After this many it stays in the table for you to look at. */
export const MOST_TRIES = 8;

/** Call it with the transaction of the change that needs it. */
export const later = (tx: Db, kind: string, data: unknown, runAt = new Date()) =>
  tx.insert(jobs).values({ kind, data, runAt });

/** Takes the next job that is due. Several servers can ask at once, each gets another one. Tries come after 1, 2, 4 … minutes. */
async function take(db: Db) {
  const next = db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(lte(jobs.runAt, sql`now()`), lt(jobs.tries, MOST_TRIES)))
    .orderBy(asc(jobs.runAt))
    .limit(1)
    .for("update", { skipLocked: true });
  const [job] = await db
    .update(jobs)
    .set({ tries: sql`${jobs.tries} + 1`, runAt: sql`now() + interval '1 minute' * power(2, ${jobs.tries})` })
    .where(eq(jobs.id, sql`(${next})`))
    .returning();
  return job;
}

export interface Job {
  id: string;
  data: unknown;
}
/** What each kind does. A job has less than a minute: that is when somebody else may take it. */
export type Work = Record<string, (job: Job) => Promise<void>>;

/** Runs what is due, one after the other, until nothing is left or the time is up. */
export async function runJobs(db: Db, work: Work, seconds = 40) {
  const end = Date.now() + seconds * 1000;
  let done = 0;
  while (Date.now() < end) {
    const job = await take(db);
    if (!job) break;
    try {
      const run = work[job.kind];
      if (!run) throw new Error(`Nobody does the job ${job.kind}`);
      await run(job);
      await db.delete(jobs).where(eq(jobs.id, job.id));
      done++;
    } catch (error) {
      console.error(error);
    }
  }
  return done;
}

const hash = (text: string) => createHash("sha256").update(text).digest();

/** For the clock that wakes it up. It sends "Authorization: Bearer <secret>". */
export async function answerClock(request: Request, { db, secret, work }: { db: Db; secret: string; work: Work }) {
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(hash(given), hash(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  return Response.json({ done: await runJobs(db, work) });
}
```

```ts title="src/features/jobs/store.test.ts"
import { afterEach, beforeAll, expect, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { answerClock, later, MOST_TRIES, runJobs } from "./store.server.ts";
import { jobs } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
afterEach(() => db.delete(jobs));

const ask = (authorization: string, secret = "s3cret") =>
  answerClock(new Request("https://site.example/api/jobs", { headers: { authorization } }), { db, secret, work: {} });

test("a job runs once, and one for tomorrow waits", async () => {
  const sent: unknown[] = [];
  await later(db, "mail", { to: "ada" });
  await later(db, "mail", { to: "ben" }, new Date(Date.now() + 86_400_000));
  const mail = ({ data }: { data: unknown }) => Promise.resolve(void sent.push(data));
  expect(await runJobs(db, { mail })).toBe(1);
  expect(await runJobs(db, { mail })).toBe(0);
  expect(sent).toEqual([{ to: "ada" }]);
});

test("a change that fails takes its job back", async () => {
  const change = db.transaction(async (tx) => {
    await later(tx, "mail", {});
    throw new Error("no room");
  });
  await expect(change).rejects.toThrow("no room");
  expect(await runJobs(db, {})).toBe(0);
});

test("a job that fails comes back later, and stops after some tries", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  let tries = 0;
  const mail = () => Promise.reject(new Error(`try ${++tries}`));
  await later(db, "mail", {});
  await runJobs(db, { mail });
  await runJobs(db, { mail });
  expect(tries).toBe(1);
  for (let i = 0; i < MOST_TRIES + 3; i++) {
    await db.update(jobs).set({ runAt: sql`now()` });
    await runJobs(db, { mail });
  }
  expect(tries).toBe(MOST_TRIES);
  expect(await db.select().from(jobs)).toHaveLength(1);
  quiet.mockRestore();
});

test("only the clock wakes it up", async () => {
  expect((await ask("Bearer wrong")).status).toBe(401);
  expect((await ask("Bearer ", "")).status).toBe(401);
  expect(await (await ask("Bearer s3cret")).json()).toEqual({ done: 0 });
});
```

Hours of work, or steps that wait for people? Use the durable workflows of your host, or a service such as Inngest or Trigger.dev. `later` stays, its job starts the workflow.
