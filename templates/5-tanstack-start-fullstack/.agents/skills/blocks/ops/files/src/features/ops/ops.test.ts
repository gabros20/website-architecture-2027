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
import { answerOps, stateOf } from "./door.server.ts";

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
const settings = { OPS_AGENT_URL: server.url.href, OPS_AGENT_KEY: "agent-key", ALARM_URL: `${server.url.href}chat` };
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
  Object.assign(env(), { OPS_AGENT_URL: undefined, OPS_AGENT_KEY: undefined, ALARM_URL: undefined });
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
  Object.assign(env(), { OPS_AGENT_URL: undefined });
  await alarm("Three", db);
  expect(heard).toHaveLength(2);
  expect(await db.$count(jobs)).toBe(0);
});

test("a late job starts the agent inside the change that says so", async () => {
  await later(
    db,
    "mail",
    { to: "ada@example.com", subject: "Hello", text: "Hello" },
    { at: new Date(Date.now() - 20 * 60_000) },
  );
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
  await later(
    db,
    "mail",
    { to: "ada@example.com", subject: "Hello", text: "Hello" },
    { at: new Date(Date.now() - 20 * 60_000) },
  );
  await runJobs(db, {
    mail: () => Promise.reject(new Error("The mail service answered 401 for Ada Kern, ada@example.com")),
  });
  const said = await (await ops("GET")).text();
  const { ok, jobs: failing, repairs: known } = JSON.parse(said) as Awaited<ReturnType<typeof stateOf>>;
  expect(ok).toBe(false);
  expect(failing).toMatchObject([{ kind: "mail", error: "Error 401", count: 1, tries: 1 }]);
  expect(known.map(({ name }) => name).toSorted()).toEqual(["forgetFaults", "retryJobs"]);
  expect(said).not.toMatch(/ada/i);
  expect(said).not.toContain("agent-key");
});

test("it also says which errors the app has, and what is wrong without one", async () => {
  await saveFault(db, { key: "a", what: "TypeError: Ada Kern has no order", place: "GET /pay" }, 3);
  missing = 2;
  await askWatches(db, { unsent }, () => Promise.resolve());
  const said = (await (await ops("GET")).json()) as Awaited<ReturnType<typeof stateOf>>;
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
