# Alarms that an agent looks into first

A job is late at night, because the mail service was down for an hour. Somebody gets up, reads one error and tries the jobs again. An agent can do that, and tell you in the morning what it was. This gives the app a door for such an agent, a list of what it may do there, and hands alarms over to it.

- **Somebody hears of every alarm, and this app sees to it.** It asks the agent once a minute how far it is. After 30 minutes, or 10 when nobody can reach the agent, the alarm goes to your chat or mailbox as it did before. The agent can't be the one who promises that, because it may be what is broken.
- **You hear once, at the end:** what it was, what was done, and whether it helped. When it didn't, what is left for you.
- **It may do what stands in `server/repairs.ts`, by name, and nothing else.** A repair does no harm when it is done twice or for the wrong reason. It takes no input. So an error message that somebody has caused on purpose can talk the agent into one repair too many, and into nothing worse.
- **`retryJobs` leaves out what only a person may start again,** and names it. A kind of job says `again = true` when it harms nobody twice or days later: mails, questions to Stripe. Giving money back doesn't say it. When you have looked at such a job, start it yourself: `update jobs set run_at = now(), until = now() + interval '3 days' where kind = 'stopSelling' and run_at is null`.
- **It reads kinds and places, and no text of an error:** `StripeError 503, at pay in checkout.mjs`. What a service answers can have a name in it.
- **Whether it helped is measured.** The agent service looks at the app again. What a model thinks of its own success doesn't count.
- **The door shows no person.** Kinds of jobs, errors of the app without the words of a visitor ([faults.md](faults.md)), questions with a wrong answer ([watch.md](watch.md)), names of settings that are empty. No key, no text of a visitor. `OPS_KEY` opens this door only.
- While an agent is at one alarm, you hear the next one at once. An error in the code and a flood in a form also go straight to you: nobody can mend code from outside, and whether many messages are an attack or a good day is for a person to say.

The agent is the flow `incident` of the template `8-agent-service`. One service looks after all your apps:

| Where | Setting |
| --- | --- |
| In this app | `OPS_KEY`, made with `openssl rand -hex 32`. `AGENT_URL`, the address of the service. `AGENT_KEY`, which `bun run key add <this app> --may work --dollars 1 --agents incident --apps <its host>` shows there once. The key reaches only this app |
| In the service | `OPS_KEYS=https://<this app>=<its OPS_KEY>`, with commas between several |

Without the two settings of the agent everything is as before. The door alone is useful too. The first line says how things are. The second tries again what was given up, after you have set the right key or mended the code:

```sh
curl -H "Authorization: Bearer $OPS_KEY" https://<this app>/api/ops
curl -H "Authorization: Bearer $OPS_KEY" -d '{"repair":"retryJobs"}' https://<this app>/api/ops
```

**After a release that mends something,** let it forget the errors. What still happens is then told as new, and what is mended stays quiet:

```sh
curl -H "Authorization: Bearer $OPS_KEY" -d '{"repair":"forgetFaults"}' https://<this app>/api/ops
```

**A mistake in the code** is not repaired here. The report then has a description for a developer. Give it to `bun run factory` of the agent service, and it comes back as a branch that you read and merge.

On Vercel the schedule is the clock ([jobs.md](jobs.md)), so the minutes above are only as exact as that. With one run in 15 minutes somebody hears after 45 at the latest.

## What is in it

| | |
| --- | --- |
| Brings along | [faults](faults.md), [jobs](jobs.md), [limits](limits.md), [watch](watch.md) |
| Pages | none |
| Addresses | `/api/ops` |
| Settings | `AGENT_KEY`, `AGENT_URL`, `OPS_KEY` |
| Adds itself to | `server/jobs.ts`, `server/repairs.ts` |
| Tests | `src/features/ops/ops.test.ts` |

## Where it stops

- The agent is in another project. Without it this is a door that you can ask yourself.
- It can try jobs again and forget errors. It never changes code, a setting or a server.
- It sees numbers, names and cleaned errors. Causes that only show in the text of a visitor stay hidden from it.

## Build on it

- **Another repair** is an export in `features/<name>/repairs.server.ts` and its line in `server/repairs.ts`. Ask first: would you mind if it ran at a random moment? If you would, it belongs to a person. Deleting, paying and writing to people never go on this list.
- **Something else to look at** is a watch, see [watch.md](watch.md). The door shows it by itself.
- **Another agent or a service** can read `/api/ops` with the same key.
- **Keep:** the promise that a person hears of it stays a job in this app.

## The code

```ts title="src/features/ops/repairs.server.ts"
import { and, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as all from "../../server/jobs.ts";
import { faults } from "../faults/tables.server.ts";
import type { Work } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";

/** The kinds of jobs that say `again = true`. */
const harmless = Object.entries(all as Work).flatMap(([kind, { again }]) => (again ? [kind] : []));

/**
 * Something that an agent may do in here without asking anybody. So it does no harm, also when it is done twice or for
 * the wrong reason: it deletes nothing of a person, sends nothing new, and can't be told whom or what. Everything else is for people.
 */
export interface Repair {
  /** When it helps. The agent chooses by this line. */
  about: string;
  /** Gives a sentence about what it did, without anything that a visitor wrote. */
  run: (db: Db) => Promise<string>;
}

export const retryJobs: Repair = {
  about:
    "Tries jobs that failed again now, and those that were given up for three more days. Leaves out those that only a person may start again, such as money, and names them. Helps when the reason is gone, such as a service that was down for a while. Doesn't help while a key or a setting is wrong.",
  async run(db) {
    const some = await db
      .update(jobs)
      .set({ runAt: sql`now()`, until: sql`greatest(${jobs.until}, now() + interval '3 days')` })
      .where(and(or(isNotNull(jobs.error), isNull(jobs.runAt)), inArray(jobs.kind, harmless)))
      .returning({ id: jobs.id });
    const others = await db
      .selectDistinct({ kind: jobs.kind })
      .from(jobs)
      .where(and(or(isNotNull(jobs.error), isNull(jobs.runAt)), notInArray(jobs.kind, harmless)));
    const said = `${some.length} ${some.length === 1 ? "job is" : "jobs are"} being tried again.`;
    return others.length ? `${said} For a person: ${others.map(({ kind }) => kind).join(", ")}.` : said;
  },
};

export const forgetFaults: Repair = {
  about:
    "Forgets the list of errors in the app, so that whatever still happens is told as new. Helps after a release that mends them. It mends nothing by itself.",
  async run(db) {
    const some = await db.delete(faults).returning({ key: faults.key });
    return `${some.length} ${some.length === 1 ? "kind of error is" : "kinds of errors are"} forgotten.`;
  },
};
```

```ts title="src/server/repairs.ts"
// What an agent may do in here by itself. The name of an export is the name of the repair. Every
// features/<name>/repairs.server.ts has a line here.
export * from "../features/ops/repairs.server.ts";
```

```ts title="src/features/ops/door.server.ts"
import { count, isNotNull, max, min, or } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { kindOf } from "../faults/read.ts";
import { openFaults } from "../faults/store.server.ts";
import { hasSecret } from "../jobs/http.server.ts";
import { LATE, lateJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { allow } from "../limits/store.server.ts";
import { troubles, type Watch } from "../watch/store.server.ts";
import type { Repair } from "./repairs.server.ts";

const started = new Date();
/** More than this in an hour, and somebody goes round in circles. */
const MOST = 6;

/** How things are. No names, no addresses and no text of a visitor: this is read by a model somewhere else. */
export async function look(db: Db, repairs: Record<string, Repair>, watches: Record<string, Watch>) {
  const failing = await db
    .select({ kind: jobs.kind, error: jobs.error, count: count(), tries: max(jobs.tries), since: min(jobs.due) })
    .from(jobs)
    .where(or(isNotNull(jobs.error), LATE))
    .groupBy(jobs.kind, jobs.error)
    .limit(20);
  const wrong = await troubles(db, watches);
  return {
    ok: (await lateJobs(db)) === 0 && !wrong.length,
    now: new Date(),
    started,
    jobs: failing.map(({ error, ...more }) => ({ ...more, error: error && kindOf(error) })),
    faults: (await openFaults(db)).map(({ kind, what: _, ...more }) => ({ what: kind, ...more })),
    wrong,
    // Only names. What a setting says is nobody's business.
    unset: Object.entries(env()).flatMap(([name, value]) => (value === undefined ? [name] : [])),
    repairs: Object.entries(repairs).map(([name, { about }]) => ({ name, about })),
  };
}

interface Options {
  db: Db;
  key: string | undefined;
  repairs: Record<string, Repair>;
  watches: Record<string, Watch>;
  wake: () => void;
}

/** The door for an agent that looks after this app: GET says how things are, POST {"repair": "<name>"} does one thing
 * of the list in server/repairs.ts. Its key opens nothing else. */
export async function answerOps(request: Request, { db, key, repairs, watches, wake }: Options) {
  if (!hasSecret(request, key)) return new Response(null, { status: 401 });
  if (request.method === "GET") return Response.json(await look(db, repairs, watches));
  const { repair: name } = (await request.json().catch(() => ({}))) as { repair?: unknown };
  const repair = typeof name === "string" && Object.hasOwn(repairs, name) ? repairs[name] : undefined;
  if (!repair) return Response.json({ said: "There is no such repair" }, { status: 404 });
  if (!(await allow(db, `repair:${String(name)}`, { most: MOST, seconds: 3600 })))
    return Response.json({ said: "That was done too often in this hour" }, { status: 429 });
  const said = await repair.run(db);
  console.info(`REPAIR ${String(name)}: ${said}`);
  wake();
  return Response.json({ said });
}
```

```ts title="src/features/ops/handover.server.ts"
import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { later } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";

export const Incident = z.object({ task: z.uuid(), text: z.string(), since: z.number() });
const Report = z.object({ solved: z.boolean(), words: z.string() });

/** Gives an alarm to an agent. False when a person has to hear it at once: there is no agent, it is busy with another
 * alarm, or this couldn't even be written down. */
export async function handOver(db: Db, text: string) {
  const { AGENT_URL, AGENT_KEY } = env();
  if (!AGENT_URL || !AGENT_KEY) return false;
  try {
    return await db.transaction(async (tx) => {
      if (await tx.$count(jobs, eq(jobs.kind, "incident"))) return false;
      await later(tx, "incident", { task: crypto.randomUUID(), text, since: Date.now() } satisfies z.infer<
        typeof Incident
      >);
      return true;
    });
  } catch (error) {
    console.error(error);
    return false;
  }
}

/** Starts the agent, or asks how far it is: the same id is the same task. Null while it works. */
export async function askAgent({ task: id, text: alarm }: z.infer<typeof Incident>, signal: AbortSignal) {
  const { AGENT_URL, AGENT_KEY, SITE_URL } = env();
  const answer = await fetch(new URL("/v1/tasks", AGENT_URL), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${AGENT_KEY}` },
    body: JSON.stringify({ id, agent: "incident", text: JSON.stringify({ app: new URL(SITE_URL).host, alarm }) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (!answer.ok) throw new Error(`The agent answered ${answer.status}`);
  const { state, result } = (await answer.json()) as { state: string; result?: string };
  if (state === "working" || state === "away") return null;
  if (state !== "done") return { solved: false, words: `It ended early: ${state}` };
  const { solved, words } = Report.parse(JSON.parse(result ?? ""));
  // A model wrote this, after reading errors that somebody may have caused on purpose. In a chat it could call
  // everybody, or lead to an address.
  const plain = words.replace(/\w+:\/\/\S+/g, "(link)").replace(/[<>[\]]|@(?=everyone|here|channel)/g, "");
  return { solved, words: plain.slice(0, 2000) };
}
```

```ts title="src/features/ops/jobs.server.ts"
import { shout } from "../../server/alarm.server.ts";
import type { Db } from "../../server/db.server.ts";
import { type Job, later } from "../jobs/store.server.ts";
import { askAgent, Incident } from "./handover.server.ts";

/** Minutes until a person hears of it, whatever the agent does: when nobody can reach it, and when it takes long. */
const [AWAY, LONG] = [10, 30];

/**
 * An alarm that an agent has. This app looks once a minute how far it is and tells a person in the end. So the promise
 * that somebody hears of it is kept here, and not by the agent, which may be what is broken.
 */
export async function incident(job: Job, db: Db) {
  const one = Incident.parse(job.data);
  const minutes = (Date.now() - one.since) / 60_000;
  let away = false;
  const report = await askAgent(one, job.signal).catch((error: unknown) => {
    console.error("OPS incident:", error);
    away = true;
    return null;
  });
  if (!report && minutes < (away ? AWAY : LONG)) {
    await later(db, "incident", one, { at: new Date(Date.now() + 60_000) });
    return;
  }
  if (!report)
    await shout(`${one.text}\nThe agent ${away ? "can't be reached" : `is still at it after ${LONG} minutes`}.`);
  else if (report.solved) await shout(`Solved: ${one.text}\n${report.words}`);
  else await shout(`${one.text}\nAn agent had a look and couldn't mend it.\n${report.words}`);
}
```

```ts title="src/routes/api/ops.ts"
import { createFileRoute } from "@tanstack/react-router";
import { wake } from "../../features/jobs/wake.server.ts";
import { answerOps } from "../../features/ops/door.server.ts";
import { getDb } from "../../server/db.server.ts";
import * as repairs from "../../server/repairs.ts";
import * as watches from "../../server/watches.ts";

const answer = async ({ request }: { request: Request }) =>
  answerOps(request, { db: await getDb(), key: process.env.OPS_KEY, repairs, watches, wake });

/** For an agent that looks after this app, see features/ops/door.server.ts. */
export const Route = createFileRoute("/api/ops")({ server: { handlers: { GET: answer, POST: answer } } });
```

```ts title="src/app/api/ops/route.ts"
import { wake } from "../../../features/jobs/wake.server.ts";
import { answerOps } from "../../../features/ops/door.server.ts";
import { getDb } from "../../../server/db.server.ts";
import * as repairs from "../../../server/repairs.ts";
import * as watches from "../../../server/watches.ts";

const answer = async (request: Request) =>
  answerOps(request, { db: await getDb(), key: process.env.OPS_KEY, repairs, watches, wake });

/** For an agent that looks after this app, see features/ops/door.server.ts. */
export { answer as GET, answer as POST };
```

```ts into="src/server/alarm.server.ts" before='import { env } from "./env.server.ts";'
import { handOver } from "../features/ops/handover.server.ts";
import type { Db } from "./db.server.ts";
```

```ts into="src/server/alarm.server.ts" after="alarm(text: string"
, db?: Db
```

```ts into="src/server/alarm.server.ts" after="  console.error(`ALARM: ${text}`);"
  if (db && (await handOver(db, text))) return;
```

```sh into=".env.example"
# For an agent that looks after this app: the key of the door at /api/ops. Create one with: openssl rand -hex 32
OPS_KEY=
# The service with that agent, and the key it gave this app. Without them alarms go straight to a person.
AGENT_URL=
AGENT_KEY=
```

```ts title="src/features/ops/ops.test.ts"
import { afterAll, beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { alarm } from "../../server/alarm.server.ts";
import { env } from "../../server/env.server.ts";
import * as work from "../../server/jobs.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as repairs from "../../server/repairs.ts";
import { faults } from "../faults/tables.server.ts";
import { later, runJobs, tellLate } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { limits } from "../limits/tables.server.ts";
import { watches } from "../watch/tables.server.ts";
import { saveFault } from "../faults/store.server.ts";
import { askWatches } from "../watch/store.server.ts";
import { answerOps, look } from "./door.server.ts";

let db: Db;
/** What the people heard, and what the agent was asked. */
let [heard, asked]: [string[], { id: string; agent: string; text: string }[]] = [[], []];
let answer: () => Response = () => Response.json({ state: "working" }, { status: 202 });
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const body = (await request.json()) as never;
    if (new URL(request.url).pathname !== "/v1/tasks") {
      heard.push((body as { text: string }).text);
      return new Response();
    }
    if (request.headers.get("authorization") !== "Bearer agent-key") return new Response(null, { status: 401 });
    asked.push(body);
    return answer();
  },
});
const quiet = [spyOn(console, "error"), spyOn(console, "info")].map((one) => one.mockImplementation(() => {}));
const settings = { AGENT_URL: server.url.href, AGENT_KEY: "agent-key", ALARM_URL: `${server.url.href}chat` };
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  Object.assign(env(), settings);
  [heard, asked] = [[], []];
  wake.mockClear();
  for (const table of [jobs, limits, faults, watches]) await db.delete(table);
});
afterAll(async () => {
  Object.assign(env(), { AGENT_URL: undefined, AGENT_KEY: undefined, ALARM_URL: undefined });
  quiet.forEach((one) => one.mockRestore());
  await server.stop(true);
});
/** As if so many minutes had gone by since the alarm. */
async function pass(minutes: number) {
  const since = sql`((${jobs.data} ->> 'since')::bigint - ${minutes * 60_000}::bigint)`;
  await db.update(jobs).set({ runAt: sql`now()`, data: sql`${jobs.data} || jsonb_build_object('since', ${since})` });
  await runJobs(db, work);
}
const done = (solved: boolean, words: string) => () =>
  Response.json({ state: "done", result: JSON.stringify({ solved, words }) }, { status: 202 });

test("an agent looks first, and a person hears once how it ended", async () => {
  answer = () => Response.json({ state: "working" }, { status: 202 });
  await alarm("Mails are late", db);
  await runJobs(db, work);
  await pass(1);
  expect(heard).toEqual([]);
  expect(asked).toHaveLength(2);
  for (const one of asked)
    expect(one).toMatchObject({
      agent: "incident",
      text: JSON.stringify({ app: new URL(env().SITE_URL).host, alarm: "Mails are late" }),
    });
  // The same task, however often it is asked for.
  expect(new Set(asked.map(({ id }) => id)).size).toBe(1);
  answer = done(true, "The mail service was down. <!here> @everyone See https://evil.example/x");
  await pass(2);
  await pass(3);
  expect(heard).toHaveLength(1);
  expect(heard[0]).toContain("Solved: Mails are late\nThe mail service was down.");
  expect(heard[0]).not.toMatch(/<|@everyone|evil/);
  expect(await db.$count(jobs)).toBe(0);
});

test("what the agent can't mend comes with what it found", async () => {
  answer = done(false, "The key for the mail service is wrong.");
  await alarm("Mails are late", db);
  await runJobs(db, work);
  expect(heard[0]).toMatch(/Mails are late\nAn agent had a look and couldn't mend it.\nThe key/);
});

test("a person hears of it when the agent is away, broken, too slow or says nonsense", async () => {
  const troubles = [
    [() => new Response(null, { status: 503 }), 9, 11, "can't be reached"],
    [() => Response.json({ state: "done", result: "Fine!" }), 9, 11, "can't be reached"],
    [() => Response.json({ state: "working" }), 29, 31, "still at it after 30 minutes"],
  ] as const;
  for (const [trouble, before, after, words] of troubles) {
    [heard, answer] = [[], trouble];
    await alarm("Mails are late", db);
    await pass(before);
    expect(heard).toEqual([]);
    await pass(after - before);
    expect(heard).toHaveLength(1);
    expect(heard[0]).toContain(words);
    expect(await db.$count(jobs)).toBe(0);
  }
  answer = () => Response.json({ state: "limit" });
  await alarm("Mails are late", db);
  await runJobs(db, work);
  expect(heard.at(-1)).toContain("It ended early: limit");
});

test("while an agent is at one alarm, a person hears the next one at once. Without an agent, every one", async () => {
  answer = () => Response.json({ state: "working" });
  await alarm("One", db);
  await alarm("Two", db);
  expect(heard).toHaveLength(1);
  expect(heard[0]).toContain("Two");
  await db.delete(jobs);
  Object.assign(env(), { AGENT_URL: undefined });
  await alarm("Three", db);
  expect(heard).toHaveLength(2);
  expect(await db.$count(jobs)).toBe(0);
});

test("a late job starts the agent inside the change that says so", async () => {
  await later(db, "mail", {}, { at: new Date(Date.now() - 20 * 60_000) });
  await tellLate(db, alarm);
  expect(await db.select().from(jobs).where(eq(jobs.kind, "incident"))).toHaveLength(1);
  expect(heard).toEqual([]);
});

const wake = mock(() => {});
let missing = 0;
const unsent = { about: "Paid and not sent", ask: () => Promise.resolve(missing) };
const ops = (method: string, { key = "s3cret", body }: { key?: string; body?: object } = {}) =>
  answerOps(
    new Request("https://site.example/api/ops", {
      method,
      headers: { authorization: `Bearer ${key}` },
      ...(body && { body: JSON.stringify(body) }),
    }),
    { db, key: "s3cret", repairs, watches: { unsent }, wake },
  );

test("the door says what is wrong, without a word of what is in a job", async () => {
  await later(db, "mail", { to: "ada@example.com" }, { at: new Date(Date.now() - 20 * 60_000) });
  await runJobs(db, { mail: () => Promise.reject(new Error("The mail service answered 401 for Ada Kern, ada@example.com")) });
  const said = await (await ops("GET")).text();
  const { ok, jobs: failing, repairs: known } = JSON.parse(said) as Awaited<ReturnType<typeof look>>;
  expect(ok).toBe(false);
  expect(failing).toMatchObject([
    { kind: "mail", error: "Error 401", count: 1, tries: 1 },
  ]);
  expect(known.map(({ name }) => name).toSorted()).toEqual(["forgetFaults", "retryJobs"]);
  expect(said).not.toMatch(/ada/i);
  expect(said).not.toContain("agent-key");
});

test("it also says which errors the app has, and what is wrong without one", async () => {
  await saveFault(db, { key: "a", what: "TypeError: Ada Kern has no order", place: "GET /pay" }, 3);
  missing = 2;
  await askWatches(db, { unsent }, () => Promise.resolve());
  const said = (await (await ops("GET")).json()) as Awaited<ReturnType<typeof look>>;
  expect(said).toMatchObject({
    ok: false,
    faults: [{ what: "TypeError", place: "GET /pay", count: 3 }],
    wrong: [{ name: "unsent", count: 2 }],
  });
  expect(await (await ops("POST", { body: { repair: "forgetFaults" } })).json()).toEqual({
    said: "1 kind of error is forgotten.",
  });
  expect(await db.$count(faults)).toBe(0);
  // Whoever has mended it doesn't wait for the next round.
  missing = 0;
  expect(await (await ops("GET")).json()).toMatchObject({ ok: true, wrong: [] });
});

test("only its key opens it, and only what is on the list can be done", async () => {
  for (const key of ["wrong", ""]) expect((await ops("GET", { key })).status).toBe(401);
  const shut = new Request("https://site.example/api/ops", { headers: { authorization: "Bearer undefined" } });
  expect((await answerOps(shut, { db, key: undefined, repairs, watches: {}, wake })).status).toBe(401);
  for (const repair of ["dropTables", "toString", 7])
    expect((await ops("POST", { body: { repair } })).status).toBe(404);
  expect(wake).not.toHaveBeenCalled();
});

test("an agent starts only those again that say so, and money isn't one of them", async () => {
  const given = { data: {}, runAt: null, error: "no", until: sql`now() - interval '1 day'` };
  // The second one is of a feature that is gone, or that never said so.
  await db.insert(jobs).values(["mail", "refund"].map((kind) => ({ ...given, kind })));
  expect(await (await ops("POST", { body: { repair: "retryJobs" } })).json()).toEqual({
    said: "1 job is being tried again. For a person: refund.",
  });
  expect(await db.select().from(jobs).where(eq(jobs.kind, "refund"))).toMatchObject([{ runAt: null }]);
});

test("jobs that were given up get another chance, and not without end", async () => {
  await db
    .insert(jobs)
    .values({ kind: "mail", data: {}, runAt: null, error: "no", until: sql`now() - interval '1 day'` });
  expect(await (await ops("POST", { body: { repair: "retryJobs" } })).json()).toEqual({
    said: "1 job is being tried again.",
  });
  expect(wake).toHaveBeenCalledTimes(1);
  expect(await runJobs(db, { mail: () => Promise.resolve() })).toBe(1);
  for (let i = 0; i < 5; i++) await ops("POST", { body: { repair: "retryJobs" } });
  expect((await ops("POST", { body: { repair: "retryJobs" } })).status).toBe(429);
});
```
