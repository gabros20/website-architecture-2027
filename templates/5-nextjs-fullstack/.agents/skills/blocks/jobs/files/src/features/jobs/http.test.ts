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
