# Work after the answer

Mail after a booking, imports, reports, calls to a slow service, a reminder tomorrow at nine. A table in your own database does this well up to many thousand jobs an hour. It can't disagree with your data, and it is the same on every host.

- **Add the job in the same transaction as the change.** Then there is never one without the other. No queue outside your database can promise that.
- **Call `wake()` after the change is saved.** The first try is then right away, and the clock is only for what went wrong.
- **A job can run twice**: when a server stops in the middle, another one takes it after a minute. Give `job.id` to the other service as the idempotency key. Resend remembers a key for 24 hours, so a mail that is tried for longer can arrive twice.
- One job is one small thing with less than 50 seconds of work. A thousand mails are a thousand jobs.
- A job that fails is tried again for three days, or as many as you say with `days`. Then it stays in the table with its last error.
- **Somebody hears about it.** 15 minutes after a job was due, and again when it is given up, one line goes to `ALARM_URL`, an incoming webhook of Slack, Mattermost or Google Chat, or of Discord with `/slack` at the end of its address. `ALARM_TO` sends it by mail. Take the chat or both: mail alone says nothing when mail is what is broken. Without either it is only in the log. With [ops.md](ops.md) an agent looks for the cause first.

What wakes it up when nobody visits:

| Where it runs | The clock |
| --- | --- |
| Your own server, any container | `clock.ts` in the app itself, every five seconds |
| Vercel | The schedule in `vercel.json`, once an hour. Set `CRON_SECRET` there, or the app doesn't start. On Pro write `*/5 * * * *`. The free plan allows one every 15 minutes, and 5,000 runs a month for all your projects together |

**An alarm can't say that the alarm is broken.** Let a service that watches websites call `/api/jobs` every few minutes with the header `Authorization: Bearer <CRON_SECRET>`. It gets 503 while a job is late and nothing at all when the server is down. It is a clock too, on any host and any plan.

## What is in it

| | |
| --- | --- |
| Used by | [agents](agents.md), [booking](booking.md), [faults](faults.md), [forms](forms.md), [ops](ops.md), [selling](selling.md), [watch](watch.md) |
| Pages | none |
| Addresses | `/api/jobs` |
| Tables | `jobs` |
| Settings | `ALARM_TO`, `ALARM_URL`, `CRON_SECRET` |
| To call from your code | `alarm`, `answerClock`, `forget`, `hasSecret`, `lateJobs`, `later`, `runJobs`, `shout`, `tellLate`, `wake` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts`, `server/rounds.ts` |
| Tests | `src/features/jobs/http.test.ts`, `src/features/jobs/store.test.ts`, `src/server/alarm.test.ts` |

## Where it stops

- Jobs that need an order, a limit for each customer, a priority or a page that shows them: [pg-boss](https://github.com/timgit/pg-boss) does that in the same database and can join your transaction. Keep `later` and change what is inside.
- One job with several steps that must not repeat, that waits for a person, or takes hours: durable workflows, for example the Workflow SDK, DBOS or Inngest. `later` stays, its job starts the workflow.
- On the free plan of Vercel the second try can come an hour later. On a server of your own it takes seconds.

## Build on it

- **Another job** is an exported function in `features/<name>/jobs.server.ts`. Its name is the kind: `later(tx, "sendReport", { id })`. `bun run add` writes the line in `server/jobs.ts`, for your own feature you do. With `sendReport.again = true` below it, the agent of [ops.md](ops.md) may start it again. Leave that out where it could harm somebody: money, or a mail that is wrong tomorrow.
- **Every five minutes** is a round: an export in `rounds.server.ts` and its line in `server/rounds.ts`.
- **Something to delete after a while** is `{ column, days }` in `keep.server.ts` and its line in `server/keep.ts`.
- **The alarm somewhere else:** `server/alarm.server.ts` is the only place that knows where it goes.
- **Keep:** a job may run twice, so give `job.id` to whatever it calls. A job that was planned before a release runs after it, so it has to understand the old `data` for some days.

## The code

```ts title="src/features/jobs/tables.server.ts"
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const moment = { withTimezone: true, precision: 3 } as const;

export const jobs = pgTable(
  "jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: text().notNull(),
    data: jsonb().notNull(),
    /** When it is wanted. */
    due: timestamp(moment).defaultNow().notNull(),
    /** The next try. Null: nobody tries it again. */
    runAt: timestamp("run_at", moment).defaultNow(),
    /** Somebody works on it. After this moment another server may take it over. */
    busyUntil: timestamp("busy_until", moment),
    /** So long it is tried. After that it stays here for you to look at. */
    until: timestamp(moment).notNull(),
    tries: integer().default(0).notNull(),
    /** What went wrong last time. */
    error: text(),
    /** Somebody knows that it is late. */
    told: boolean().default(false).notNull(),
  },
  (t) => [index().on(t.runAt), index().on(t.due)],
);
```

```ts title="src/features/jobs/store.server.ts"
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { forLog } from "../../lib/log.server.ts";
import type { Db } from "../../server/db.server.ts";
import type * as all from "../../server/jobs.ts";
import { jobs } from "./tables.server.ts";

export interface Job {
  id: string;
  data: unknown;
  /** Gives up after 50 seconds. Hand it to `fetch`. */
  signal: AbortSignal;
}
/** What each kind does. After a minute another server may take the job over, so work has less than that.
 * `again`: an agent may start it again without asking anybody, see ops.md. Say so only where it harms nobody when it
 * happens twice, or days later: sendReport.again = true. */
export type Work = Record<string, ((job: Job, db: Db) => Promise<void>) & { again?: boolean }>;

/** Call it with the transaction of the change that needs it. Without `at` it is due now, by the clock of the database. */
export function later(
  tx: Db,
  kind: keyof typeof all,
  data: unknown,
  { at, days = 3 }: { at?: Date; days?: number } = {},
) {
  const due = at ? sql`${at.toISOString()}::timestamptz` : sql`now()`;
  return tx.insert(jobs).values({ kind, data, due, runAt: due, until: sql`${due} + interval '1 day' * ${days}` });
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
    // Both, for a server that still runs the version before: that one only looks at `runAt`.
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
        work[job.kind]!({ ...job, signal }, db),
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

/** Says once for each job that it is late, and once more when nobody tries it again. When this can't be said, the next
 * call says it. */
export const tellLate = (db: Db, tell: (text: string, tx: Db) => Promise<void>) =>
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
    if (gone.length) await tell(`Jobs that nobody tries any more: ${count(gone)}. Look into the table "jobs".`, tx);
  });
```

```ts title="src/features/jobs/jobs.server.ts"
import { alarm } from "../../server/alarm.server.ts";
import { type Mail, sendMail } from "../../server/mail.server.ts";
import type { Job } from "./store.server.ts";

/** later(tx, "mail", { to, subject, text }). When it runs again after a crash, its key stops a second mail. A service
 * forgets that key: Resend after 24 hours. When its answer got lost and the next try is later, two can arrive. */
export const mail = ({ id, data }: Job) => sendMail({ ...(data as Mail), key: id });
mail.again = true;

/** later(tx, "tell", { text }): an alarm that must not get lost. */
export const tell = ({ data }: Job) => alarm((data as { text: string }).text);
tell.again = true;
```

```ts title="src/features/jobs/keep.server.ts"
import { jobs } from "./tables.server.ts";

/** Those that nobody tries any more. You have a month to look at them. */
export const oldJobs = { column: jobs.until, days: 30 };
```

```ts title="src/features/jobs/http.server.ts"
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
  await forget(db, keep);
  // One that fails doesn't stop the others.
  for (const round of Object.values(rounds)) await round(db, tell).catch((error: unknown) => console.error(error));
  const late = await lateJobs(db);
  return Response.json({ done, late }, { status: late ? 503 : 200 });
}
```

```ts title="src/features/jobs/clock.ts"
/** Looks for jobs every five seconds, on a server that stays on. Vercel runs nothing between two visits: there a
 * schedule calls the same address, see vercel.json. */
export function startClock(call: (path: string, init: RequestInit) => Promise<Response>) {
  if (process.env.VERCEL) {
    if (!process.env.CRON_SECRET) throw new Error("Missing or wrong settings: CRON_SECRET");
    return;
  }
  // When nobody else calls, only this process needs to know it.
  process.env.CRON_SECRET ||= crypto.randomUUID();
  const headers = { authorization: `Bearer ${process.env.CRON_SECRET}` };
  let busy = false;
  const look = async () => {
    if (busy) return;
    busy = true;
    // 503 says that a job is late, and the alarm has told that already.
    await call("/api/jobs", { headers }).catch((error: unknown) => console.error(error));
    busy = false;
  };
  setInterval(() => void look(), 5_000).unref();
}
```

```ts title="src/server/jobs.ts"
// What each kind of job does. The name of an export is the kind. Every features/<name>/jobs.server.ts has a line here.
export * from "../features/jobs/jobs.server.ts";
```

```ts title="src/server/keep.ts"
// What is too old goes, a day at a time: a row is deleted so many days after the time in this column. Tables without a
// line here keep everything. Every features/<name>/keep.server.ts has a line here.
export * from "../features/jobs/keep.server.ts";
```

```ts title="src/features/jobs/rounds.server.ts"
export { tellLate } from "./store.server.ts";
```

```ts title="src/server/rounds.ts"
// What the clock looks after each time. Every features/<name>/rounds.server.ts has a line here.
export * from "../features/jobs/rounds.server.ts";
```

```ts title="src/server/alarm.server.ts"
import { env } from "./env.server.ts";
import { sendMail } from "./mail.server.ts";

/** Tells the people who run this. Never put in what a visitor wrote: it is read in a chat, and stays there. */
export async function alarm(text: string) {
  console.error(`ALARM: ${text}`);
  await shout(text);
}

/** Sends a line to a chat, to an address, or to both. One of them is enough: the other may be what is broken. */
export async function shout(text: string) {
  const { ALARM_URL, ALARM_TO, SITE_URL } = env();
  const line = `${new URL(SITE_URL).host}: ${text}`;
  const ways: Promise<void>[] = [];
  if (ALARM_URL) ways.push(chat(ALARM_URL, line));
  if (ALARM_TO) ways.push(sendMail({ to: ALARM_TO, subject: line.split("\n")[0]!.slice(0, 150), text: line }));
  const failed = (await Promise.allSettled(ways)).filter((way) => way.status === "rejected");
  for (const { reason } of failed) console.error(reason);
  if (ways.length && failed.length === ways.length) throw new Error("The alarm reached nobody");
}

async function chat(url: string, text: string) {
  const answer = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new Error(`ALARM_URL answered ${answer.status}`);
}
```

```ts title="src/features/jobs/wake.server.ts" only="tanstack"
import { getRequest } from "@tanstack/react-start/server";
import { getDb } from "../../server/db.server.ts";
import * as work from "../../server/jobs.ts";
import { runJobs } from "./store.server.ts";

const run = async () => runJobs(await getDb(), work);

/** Starts what is due, and the visitor doesn't wait for it. Call it after the change is saved, never inside its
 * transaction. What it doesn't finish, the clock does. */
export function wake() {
  const running = run().catch((error: unknown) => console.error(error));
  (getRequest() as { waitUntil?: (work: Promise<unknown>) => void }).waitUntil?.(running);
}
```

```ts title="src/features/jobs/wake.server.ts" only="nextjs"
import "server-only";
import { after } from "next/server";
import { getDb } from "../../server/db.server.ts";
import * as work from "../../server/jobs.ts";
import { runJobs } from "./store.server.ts";

/** Starts what is due, and the visitor doesn't wait for it. Call it after the change is saved, never inside its
 * transaction. What it doesn't finish, the clock does. */
export const wake = () => after(async () => runJobs(await getDb(), work));
```

```ts title="src/routes/api/jobs.ts"
import { createFileRoute } from "@tanstack/react-router";
import { answerClock } from "../../features/jobs/http.server.ts";
import { alarm } from "../../server/alarm.server.ts";
import { getDb } from "../../server/db.server.ts";
import * as keep from "../../server/keep.ts";
import * as rounds from "../../server/rounds.ts";
import * as work from "../../server/jobs.ts";

/** The clock calls it, see features/jobs/clock.ts. */
export const Route = createFileRoute("/api/jobs")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        answerClock(request, { db: await getDb(), secret: process.env.CRON_SECRET, work, keep, rounds, tell: alarm }),
    },
  },
});
```

```ts title="src/app/api/jobs/route.ts"
import { answerClock } from "../../../features/jobs/http.server.ts";
import { alarm } from "../../../server/alarm.server.ts";
import { getDb } from "../../../server/db.server.ts";
import * as keep from "../../../server/keep.ts";
import * as rounds from "../../../server/rounds.ts";
import * as work from "../../../server/jobs.ts";

/** The clock calls it, see features/jobs/clock.ts. */
export const GET = async (request: Request) =>
  answerClock(request, { db: await getDb(), secret: process.env.CRON_SECRET, work, keep, rounds, tell: alarm });
```

```ts into="src/server/boot.ts" only="tanstack" before='import { env } from "./env.server.ts";'
import { serverFetch } from "nitro/app";
import { startClock } from "../features/jobs/clock.ts";
```

```ts into="src/server/boot.ts" only="tanstack" after="  env();"
  startClock((path, init) => serverFetch(path, init));
```

```ts into="src/instrumentation.ts" only="nextjs" after='  const { env } = await import("./server/env.server.ts");'
  const { startClock } = await import("./features/jobs/clock.ts");
```

```ts into="src/instrumentation.ts" only="nextjs" after="    env();"
    // It calls the server from outside: this file is a program of its own, with a second connection to the database.
    startClock((path, init) => fetch(`http://localhost:${process.env.PORT ?? 3000}${path}`, init));
```

```json into="vercel.json"
{
  "schedules": {
    "jobs": { "schedule": "0 * * * *", "path": "/api/jobs", "requestMethod": "GET" }
  }
}
```

```ts title="src/server/alarm.test.ts"
import { afterAll, beforeEach, expect, spyOn, test } from "bun:test";
import { shout } from "./alarm.server.ts";
import { env } from "./env.server.ts";
import * as mails from "./mail.server.ts";

let [said, isDown]: [string[], boolean] = [[], false];
const chat = Bun.serve({
  port: 0,
  async fetch(request) {
    if (isDown) return new Response(null, { status: 500 });
    said.push(((await request.json()) as { text: string }).text);
    return new Response();
  },
});
const send = spyOn(mails, "sendMail").mockImplementation(() => Promise.resolve());
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeEach(() => {
  [said, isDown] = [[], false];
  send.mockClear();
  quiet.mockClear();
  Object.assign(env(), { ALARM_URL: chat.url.href, ALARM_TO: "me@example.com" });
});
afterAll(async () => {
  Object.assign(env(), { ALARM_URL: undefined, ALARM_TO: undefined });
  send.mockRestore();
  quiet.mockRestore();
  await chat.stop(true);
});

test("an alarm goes to the chat and to the address", async () => {
  await shout("Jobs are late\nThree of them");
  expect(said[0]).toEndWith(": Jobs are late\nThree of them");
  const [mail] = send.mock.calls[0]!;
  expect(mail.to).toBe("me@example.com");
  expect(mail.subject).toEndWith(": Jobs are late");
});

test("one way that is broken is in the log, and two are an error, so that it is tried again", async () => {
  isDown = true;
  await shout("Late");
  expect(send).toHaveBeenCalledTimes(1);
  expect(quiet).toHaveBeenCalledTimes(1);
  send.mockImplementationOnce(() => Promise.reject(new Error("The mail service answered 503")));
  await expect(shout("Late")).rejects.toThrow("The alarm reached nobody");
});
```

```sh into=".env.example"
# Where the app says that work is late or was given up: an incoming webhook of Slack, Mattermost, Google Chat, or of
# Discord with /slack at the end. It gets {"text": "…"}. Without it, that is only in the log.
ALARM_URL=
# The same by mail. Best beside the chat, because mail may be what is broken.
ALARM_TO=
# For whoever wakes up the jobs at /api/jobs: Vercel, or a service that watches the site. Create one with: openssl rand -hex 32
CRON_SECRET=
```

```ts title="src/features/jobs/store.test.ts"
import { afterAll, afterEach, beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { lateJobs, later, runJobs, tellLate } from "./store.server.ts";
import { jobs } from "./tables.server.ts";

let db: Db;
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(jobs);
});
afterEach(() => quiet.mockClear());
afterAll(() => quiet.mockRestore());

/** As if so much time had gone by. */
const pass = (time: string) =>
  db.update(jobs).set({
    due: sql`${jobs.due} - ${time}::interval`,
    runAt: sql`${jobs.runAt} - ${time}::interval`,
    busyUntil: sql`${jobs.busyUntil} - ${time}::interval`,
    until: sql`${jobs.until} - ${time}::interval`,
  });
const fail = () => Promise.reject(new Error("no"));

test("a job runs once, and one for tomorrow waits", async () => {
  const sent: unknown[] = [];
  const mail = ({ data }: { data: unknown }) => Promise.resolve(void sent.push(data));
  await later(db, "mail", { to: "ada" });
  await later(db, "mail", { to: "ben" }, { at: new Date(Date.now() + 86_400_000) });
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
  expect(await db.$count(jobs)).toBe(0);
});

test("a job that fails is tried for three days, and stays with its reason", async () => {
  const mail = mock(fail);
  await later(db, "mail", {});
  const pauses: number[] = [];
  for (let minutes = 0; minutes < 4 * 24 * 60; minutes += 30) {
    const before = mail.mock.calls.length;
    await runJobs(db, { mail });
    if (mail.mock.calls.length > before) pauses.push(minutes);
    await pass("30 minutes");
  }
  // Often in the first hours, and still on the third day.
  expect(pauses.filter((at) => at <= 240).length).toBeGreaterThanOrEqual(4);
  expect(pauses.at(-1)).toBeGreaterThan(2 * 24 * 60);
  expect(pauses.at(-1)).toBeLessThanOrEqual(3 * 24 * 60);
  const [left] = await db.select().from(jobs);
  expect(left).toMatchObject({ runAt: null });
  expect(left!.error).toContain("no");
});

test("work that hangs is let go, and a server that was too slow changes nothing", async () => {
  await later(db, "mail", {});
  // While the first one works, a minute goes by and a second one takes the job over.
  const second = mock(() => Promise.resolve());
  const slow = async () => {
    await pass("2 minutes");
    await runJobs(db, { mail: () => second().then(fail) });
  };
  // The slow one finished nothing: the job was somebody else's by then.
  expect(await runJobs(db, { mail: slow })).toBe(0);
  expect(second).toHaveBeenCalledTimes(1);
  expect(await db.select().from(jobs)).toMatchObject([{ tries: 2 }]);
});

test("whoever says 'try again' while it runs starts nothing", async () => {
  await later(db, "mail", {});
  const second = mock(() => Promise.resolve());
  const first = async () => {
    await db.update(jobs).set({ runAt: sql`now()` });
    expect(await runJobs(db, { mail: second })).toBe(0);
  };
  expect(await runJobs(db, { mail: first })).toBe(1);
  expect(second).not.toHaveBeenCalled();
  // And after a failure it is free again.
  await later(db, "mail", {});
  await runJobs(db, { mail: fail });
  await db.update(jobs).set({ runAt: sql`now()` });
  expect(await runJobs(db, { mail: second })).toBe(1);
});

test("an old version leaves the jobs of a new one alone", async () => {
  await later(db, "mail", {});
  expect(await runJobs(db, { other: fail })).toBe(0);
  expect(await db.select().from(jobs)).toMatchObject([{ tries: 0 }]);
});

test("a late job is told once, and once more when it is given up", async () => {
  const told: string[] = [];
  const tell = (text: string) => Promise.resolve(void told.push(text));
  await later(db, "mail", { to: "ada@example.com" });
  await runJobs(db, { mail: fail });
  await tellLate(db, tell);
  expect([told.length, await lateJobs(db)]).toEqual([0, 0]);
  await pass("16 minutes");
  await expect(tellLate(db, fail)).rejects.toThrow("no");
  await tellLate(db, tell);
  await tellLate(db, tell);
  expect(told).toEqual(["Jobs that are 15 minutes late: 1 (mail). They are still being tried."]);
  await pass("3 days");
  await runJobs(db, { mail: fail });
  await tellLate(db, tell);
  await tellLate(db, tell);
  expect(told).toHaveLength(2);
  expect(told[1]).toContain("nobody tries any more: 1 (mail)");
  expect(await lateJobs(db)).toBe(1);
});
```

```ts title="src/features/jobs/http.test.ts"
import { beforeAll, expect, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as everything from "../../server/keep.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as rounds from "../../server/rounds.ts";
import { answerClock, forget } from "./http.server.ts";
import { later } from "./store.server.ts";
import { jobs } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});

const told: string[] = [];
const ask = (authorization: string, secret: string | undefined = "s3cret", more = {}) =>
  answerClock(new Request("https://site.example/api/jobs", { headers: { authorization } }), {
    db,
    secret,
    work: { mail: () => Promise.resolve() },
    keep: everything,
    rounds: { ...more, ...rounds },
    tell: (text) => Promise.resolve(void told.push(text)),
  });

test("only somebody with the secret wakes it up", async () => {
  expect((await ask("Bearer wrong")).status).toBe(401);
  expect((await ask("Bearer ", "")).status).toBe(401);
  expect((await ask("Bearer undefined", undefined)).status).toBe(401);
  expect(await (await ask("Bearer s3cret")).json()).toEqual({ done: 0, late: 0 });
});

test("a job that nobody can do makes the answer a 503, for whoever watches", async () => {
  await db.insert(jobs).values({
    kind: "gone",
    data: {},
    due: sql`now() - interval '1 hour'`,
    until: sql`now() + interval '1 day'`,
  });
  // And a round that fails doesn't keep the others from saying it.
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const answer = await ask("Bearer s3cret", "s3cret", { broken: () => Promise.reject(new Error("no")) });
  expect(quiet).toHaveBeenCalledTimes(1);
  quiet.mockRestore();
  expect([answer.status, await answer.json()]).toEqual([503, { done: 0, late: 1 }]);
  expect(told).toHaveLength(1);
  expect(told[0]).toContain("1 (gone)");
});

test("what is too old is deleted, and nothing else", async () => {
  await db.delete(jobs);
  await later(db, "mail", {});
  await later(db, "mail", {}, { at: new Date(Date.now() - 40 * 86_400_000) });
  await forget(db, { old: { column: jobs.until, days: 30 } });
  expect(await db.$count(jobs)).toBe(1);
  // Every entry of the list is a real column of a table in this project.
  await forget(db, everything);
});
```
