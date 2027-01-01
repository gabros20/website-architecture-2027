import { beforeAll, beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { historyOf } from "../history/store.server.ts";
import { later, runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { staff } from "../staff/tables.server.ts";
import { jobsInTrouble, letGo, tryAgain } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db
    .insert(user)
    .values(["ada", "sam"].map((id) => ({ id, name: id, email: `${id}@example.com`, twoFactorEnabled: true })));
  await db.insert(staff).values({ id: "sam" });
});
beforeEach(() => db.delete(jobs));

/** A job that failed once and is given up. */
async function stuck() {
  await later(db, "tell", { text: "Hello" });
  await runJobs(db, { tell: () => Promise.reject(new Error("The service is away")) });
  await db.update(jobs).set({ runAt: null });
  return (await jobsInTrouble(db, "sam"))[0]!;
}

test("staff sees what failed and why, and nobody else does", async () => {
  await stuck();
  await later(db, "tell", { text: "Fine" });
  const seen = await jobsInTrouble(db, "sam");
  expect(seen).toMatchObject([{ kind: "tell", runAt: null, tries: 1 }]);
  expect(JSON.parse(seen[0]!.data)).toEqual({ text: "Hello" });
  expect(seen[0]!.error).toContain("away");
  expect(await jobsInTrouble(db, "ada")).toEqual([]);
});

test("a job is tried again, once for each decision, and the history knows who wanted it", async () => {
  const job = await stuck();
  expect(await tryAgain(db, "ada", job)).toBe(false);
  expect(await tryAgain(db, "sam", job)).toBe(true);
  const heard: unknown[] = [];
  expect(await runJobs(db, { tell: ({ data }: { data: unknown }) => Promise.resolve(void heard.push(data)) })).toBe(1);
  expect(heard).toEqual([{ text: "Hello" }]);
  expect(await tryAgain(db, "sam", job)).toBe(false);
  expect(await historyOf(db, `job:${job.id}`)).toMatchObject([{ who: "user:sam", did: "try job again" }]);
});

test("what a server is at, or somebody tried since, is left alone", async () => {
  const job = await stuck();
  await db.update(jobs).set({ busyUntil: sql`now() + interval '1 minute'` });
  expect([await tryAgain(db, "sam", job), await letGo(db, "sam", job)]).toEqual([false, false]);
  await db.update(jobs).set({ busyUntil: null, tries: 2 }).where(eq(jobs.id, job.id));
  expect([await tryAgain(db, "sam", job), await letGo(db, "sam", job)]).toEqual([false, false]);
});

test("one that isn't needed goes, and the history keeps its kind and nothing of what was in it", async () => {
  const job = await stuck();
  expect(await letGo(db, "ada", job)).toBe(false);
  expect(await letGo(db, "sam", job)).toBe(true);
  expect(await jobsInTrouble(db, "sam")).toEqual([]);
  const [line] = await historyOf(db, `job:${job.id}`);
  expect([line!.did, line!.more]).toEqual(["let job go", { kind: "tell" }]);
});

test("a job that is fine can't be let go", async () => {
  await later(db, "tell", { text: "Tomorrow" }, { at: new Date(Date.now() + 86_400_000) });
  const [job] = await db.select().from(jobs);
  expect(await letGo(db, "sam", job!)).toBe(false);
});
