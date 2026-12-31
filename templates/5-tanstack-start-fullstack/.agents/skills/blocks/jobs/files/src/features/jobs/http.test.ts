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

test("it deletes at most once an hour, and a delete that fails keeps nobody from hearing the alarm", async () => {
  const old = { until: sql`now() - interval '40 days'`, runAt: null, told: true };
  const add = () => db.insert(jobs).values({ kind: "old", data: {}, due: sql`now() - interval '50 days'`, ...old });
  const at = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(at + 2 * 3_600_000);
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  let count = 0;
  const counts = {
    count: () => {
      count++;
      return Promise.resolve();
    },
  };
  try {
    await db.delete(jobs);
    await add();
    // The first try breaks. The next call tries again, and doesn't wait for an hour.
    const broken = spyOn(db, "delete").mockImplementationOnce(() => {
      throw new Error("no");
    });
    await ask("Bearer s3cret", "s3cret", counts);
    broken.mockRestore();
    expect([count, quiet.mock.calls.length, await db.$count(jobs)]).toEqual([1, 1, 1]);
    await ask("Bearer s3cret");
    expect(await db.$count(jobs)).toBe(0);
    await add();
    await ask("Bearer s3cret");
    expect(await db.$count(jobs)).toBe(1);
    clock.mockReturnValue(at + 3.1 * 3_600_000);
    await ask("Bearer s3cret");
    expect(await db.$count(jobs)).toBe(0);
  } finally {
    clock.mockRestore();
    quiet.mockRestore();
  }
});

test("what is too old is deleted, and nothing else", async () => {
  await db.delete(jobs);
  await later(db, "tell", { text: "Hello" });
  await later(db, "tell", { text: "Hello" }, { at: new Date(Date.now() - 40 * 86_400_000) });
  await forget(db, { old: { column: jobs.until, days: 30 } });
  expect(await db.$count(jobs)).toBe(1);
  // Every entry of the list is a real column of a table in this project.
  await forget(db, everything);
});
