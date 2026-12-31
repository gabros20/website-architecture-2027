import { afterAll, afterEach, beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { lateJobs, later, runJobs, tellLate } from "./store.server.ts";
import { jobs } from "./tables.server.ts";

const hello = { to: "ada@example.com", subject: "Hello", text: "Hello" };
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
  await later(db, "mail", { ...hello, to: "ada" });
  await later(db, "mail", { ...hello, to: "ben" }, { at: new Date(Date.now() + 86_400_000) });
  expect(await runJobs(db, { mail })).toBe(1);
  expect(await runJobs(db, { mail })).toBe(0);
  expect(sent).toEqual([{ ...hello, to: "ada" }]);
});

test("a change that fails takes its job back", async () => {
  const change = db.transaction(async (tx) => {
    await later(tx, "mail", hello);
    throw new Error("no room");
  });
  await expect(change).rejects.toThrow("no room");
  expect(await db.$count(jobs)).toBe(0);
});

test("a job that fails is tried for three days, and stays with its reason", async () => {
  const mail = mock(fail);
  await later(db, "mail", hello);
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
  await later(db, "mail", hello);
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
  await later(db, "mail", hello);
  const second = mock(() => Promise.resolve());
  const first = async () => {
    await db.update(jobs).set({ runAt: sql`now()` });
    expect(await runJobs(db, { mail: second })).toBe(0);
  };
  expect(await runJobs(db, { mail: first })).toBe(1);
  expect(second).not.toHaveBeenCalled();
  // And after a failure it is free again.
  await later(db, "mail", hello);
  await runJobs(db, { mail: fail });
  await db.update(jobs).set({ runAt: sql`now()` });
  expect(await runJobs(db, { mail: second })).toBe(1);
});

test("an old version leaves the jobs of a new one alone", async () => {
  await later(db, "mail", hello);
  expect(await runJobs(db, { other: fail })).toBe(0);
  expect(await db.select().from(jobs)).toMatchObject([{ tries: 0 }]);
});

test("a late job is told once, and once more when it is given up", async () => {
  const told: string[] = [];
  const tell = (text: string) => Promise.resolve(void told.push(text));
  await later(db, "mail", { ...hello, to: "ada@example.com" });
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

test("the job says what it needs, and nothing else can be planned for it", () => {
  // `bun run types` fails when one of these is allowed.
  const wrong = [
    // @ts-expect-error a word that the job doesn't know
    () => later(db, "tell", { words: "Hello" }),
    // @ts-expect-error a number where it wants text
    () => later(db, "tell", { text: 1 }),
    // @ts-expect-error a kind that nobody does
    () => later(db, "nothing", {}),
  ];
  expect(wrong).toHaveLength(3);
});
