import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { costOf, DOLLAR, longestFor, mostOf } from "./cost.ts";
import { pay as payFor } from "./pay.server.ts";
import { byDay, hold, holdInLine, left, record, settle, type Limit } from "./store.server.ts";
import { holds, usage, windows, type Noted } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(user);
  await db.delete(usage);
  await db.delete(holds);
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

const day = { key: "5h:ada", most: 100, hours: 5 };
const week = { key: "week:ada", most: 150, hours: 168 };
const both = [day, week];
const state = async (key: string) => {
  const [row] = await db.select().from(windows).where(eq(windows.key, key));
  return row && [row.used, row.held];
};
const pay = (id: string, cost: number) => db.transaction((tx) => settle(tx, id, cost));
const taken = async (amount: number, limits: Limit[] = both, call?: Noted) => {
  const got = await hold(db, "ada", limits, amount, { ...(call && { call }) });
  if (!got.ok) throw new Error("full");
  return got.id;
};
/** Ends a window. It is known by the millisecond of its start, so the next one has to begin in another. Outside of a test
 * hours lie between the two. */
const later = async (key: string) => {
  await db
    .update(windows)
    .set({ endsAt: sql`now() - interval '1 second'` })
    .where(eq(windows.key, key));
  await Bun.sleep(2);
};

test("the real cost takes the place of what was put aside, once", async () => {
  const id = await taken(60);
  expect(await state(day.key)).toEqual([0, 60]);
  await pay(id, 25);
  await pay(id, 25);
  expect(await state(day.key)).toEqual([25, 0]);
  expect(await state(week.key)).toEqual([25, 0]);
});

test("a full limit stops the call and names the time, and nothing is put aside anywhere", async () => {
  await pay(await taken(90), 90);
  const no = await hold(db, "ada", both, 20);
  expect(no).toEqual({ ok: false, soon: false, until: expect.any(Date) as Date, full: day.key });
  expect(await state(week.key)).toEqual([90, 0]);
});

test("money that a running call has put aside is not gone: the next one waits for it", async () => {
  const first = await taken(80);
  expect(await hold(db, "ada", both, 40)).toMatchObject({ ok: false, soon: true });
  const next = holdInLine(db, "ada", both, 40);
  await Bun.sleep(50);
  await pay(first, 10);
  expect(await next).toMatchObject({ ok: true, amount: 40 });
  // Nobody waits for money that is really gone, and nobody waits after stop was pressed.
  expect(await holdInLine(db, "ada", both, 95)).toMatchObject({ ok: false, soon: false });
  expect(await holdInLine(db, "ada", both, 80, { goOn: () => false })).toMatchObject({ ok: false, soon: true });
});

test("a full limit may say where more comes from, and the limits beside it still count", async () => {
  const asked: number[] = [];
  const bought: Limit = { key: "credits:ada", most: 60 };
  const more = (need: number) => (asked.push(need), Promise.resolve(asked.length > 1 ? undefined : bought));
  const [mine, plan] = [both.map((limit) => ({ ...limit, more })), { key: "plan:1", most: 130 }];
  await pay(await taken(90, [...mine, plan]), 90);
  // Ten are left, so this fits as it is.
  expect(await holdInLine(db, "ada", [...mine, plan], 50, { least: 10 })).toMatchObject({ ok: true, amount: 10 });
  expect(asked).toEqual([]);
  // Now nothing is. The bought ones take the place of both limits, and the plan has thirty.
  await db.delete(holds);
  await db.update(windows).set({ held: 0, used: 100 }).where(eq(windows.key, day.key));
  expect(await holdInLine(db, "ada", [...mine, plan], 50, { least: 20 })).toMatchObject({ ok: true });
  expect(asked).toEqual([20]);
  expect([await state(day.key), await state(bought.key)]).toEqual([
    [100, 0],
    [0, 30],
  ]);
  // The plan is full too, and nothing that is bought helps against that. So nothing is.
  expect(await holdInLine(db, "ada", [...mine, plan], 50)).toMatchObject({ ok: false, full: plan.key });
  expect(asked).toEqual([20]);
  // There is no more, and the answer names the limit that is full.
  expect(await holdInLine(db, "ada", mine, 50)).toMatchObject({ ok: false, full: day.key });
  expect(asked).toEqual([20, 50]);
});

test("with little left, a call gets what there is, but never less than it needs", async () => {
  await pay(await taken(70), 70);
  expect(await hold(db, "ada", both, 80, { least: 31 })).toMatchObject({ ok: false, soon: false });
  expect(await hold(db, "ada", both, 80, { least: 20 })).toMatchObject({ ok: true, amount: 30 });
  expect(await state(day.key)).toEqual([70, 30]);
  expect(await state(week.key)).toEqual([70, 30]);
});

test("the short window starts again, the week goes on", async () => {
  await pay(await taken(90), 90);
  await later(day.key);
  expect((await left(db, both)).map((l) => l.left)).toEqual([1, 0.4]);
  await pay(await taken(50), 50);
  expect(await state(day.key)).toEqual([50, 0]);
  expect(await state(week.key)).toEqual([140, 0]);
});

test("a call that comes back after its window ended does not touch the new one", async () => {
  const old = await taken(60);
  await later(day.key);
  await taken(10);
  await pay(old, 55);
  expect(await state(day.key)).toEqual([0, 10]);
  expect(await state(week.key)).toEqual([55, 10]);
});

test("a call that never comes back counts as spent, and is corrected when it does", async () => {
  const call = { model: "m", about: crypto.randomUUID(), labels: { agent: "helper" } };
  const id = await taken(60, both, call);
  await db.update(holds).set({ until: sql`now() - interval '1 second'` });
  expect((await hold(db, "ada", both, 50)).ok).toBe(false);
  expect(await state(day.key)).toEqual([60, 0]);
  // The books say so too, and what for.
  const books = () => db.select().from(usage).orderBy(usage.createdAt);
  expect(await books()).toMatchObject([{ ...call, userId: "ada", cost: 60, failed: true }]);
  await pay(id, 20);
  expect(await state(day.key)).toEqual([20, 0]);
  // Whoever settles writes the real cost into a row of its own: see bill.server.ts.
  expect((await books()).map((row) => row.cost)).toEqual([60, -60]);
});

test("what is sure, what is estimated and what may still be spent add up, also when a call comes back late", async () => {
  const numbers = async () => (await left(db, both))[0]!.money;
  expect(await numbers()).toEqual({ sure: 0, guessed: 0, running: 0, left: 100 });
  const row = { model: "m", fresh: 1, cached: 0, written: 0, output: 2, reported: false };
  const call = (cost: number, guessed = 0) => [{ ...row, userId: "ada", cost, guessed }];
  const [first, second] = [await taken(40), await taken(30)];
  await db.transaction((tx) => settle(tx, first, 25, call(25)));
  expect(await numbers()).toEqual({ sure: 25, guessed: 0, running: 30, left: 45 });
  // This one broke off after a part that the provider counted.
  await db.transaction((tx) => settle(tx, second, 20, call(20, 15)));
  expect(await numbers()).toEqual({ sure: 30, guessed: 15, running: 0, left: 55 });
  // And this one never comes back, until it does.
  const third = await taken(10);
  await db.update(holds).set({ until: sql`now() - interval '1 second'` });
  await taken(1);
  expect(await numbers()).toEqual({ sure: 30, guessed: 25, running: 1, left: 44 });
  await db.transaction((tx) => settle(tx, third, 4, call(4)));
  expect(await numbers()).toEqual({ sure: 34, guessed: 15, running: 1, left: 50 });
  // The books say the same.
  const days = await byDay(db, "ada");
  expect(days.reduce((all, { cost }) => all + cost, 0)).toBe(49);
  expect(days.reduce((all, { guessed }) => all + guessed, 0)).toBe(15);
  // A new window begins with nothing in any of them.
  await later(day.key);
  await taken(5);
  expect(await numbers()).toEqual({ sure: 0, guessed: 0, running: 5, left: 95 });
});

test("what everybody spends together is nobody's business but yours", async () => {
  const site: Limit = { key: "day:site", most: 100, hours: 24, shared: true };
  await pay(await taken(50, [site]), 50);
  expect(await left(db, [site])).toMatchObject([{ left: 0.5, money: null }]);
});

test("a limit without hours never starts again", async () => {
  const answer = { key: "answer:1", most: 30 };
  await pay(await taken(30, [answer]), 30);
  expect(await hold(db, "ada", [answer], 1)).toEqual({ ok: false, soon: false, until: null, full: answer.key });
});

test("prices become exact whole numbers", () => {
  const price = { input: 2, cached: 0.1, written: 2.5, output: 10 };
  expect(costOf({ fresh: 1_000_000, cached: 0, written: 0, output: 0 }, price)).toBe(2 * DOLLAR);
  expect(costOf({ fresh: 1, cached: 1, written: 1, output: 1 }, price)).toBe(14_600);
  expect(costOf({ fresh: 0, cached: 1, written: 0, output: 0 }, { ...price, cached: 0.0028 })).toBe(3);
  const long = { over: 100_000, input: 4, cached: 0.2, written: 5, output: 20 };
  expect(costOf({ fresh: 100_001, cached: 0, written: 0, output: 0 }, { ...price, long })).toBe(400_004_000);
  expect(mostOf(1000, 100, price)).toBe(3_500_000);
  expect(longestFor(3_500_000, 1000, price)).toBe(100);
  expect(longestFor(1_000_000, 1000, price)).toBe(0);
  expect(longestFor(mostOf(200_000, 500, { ...price, long }), 200_000, { ...price, long })).toBe(500);
  expect(longestFor(5, 1000, { input: 0, cached: 0, written: 0, output: 0 })).toBe(Infinity);
});

test("deleting an account in the middle of a call doesn't block what everybody shares", async () => {
  const site: Limit = { key: "day:site", most: 100, hours: 24, shared: true };
  await db.delete(windows).where(eq(windows.key, site.key));
  const mine = [day, site];
  const running = await taken(60, mine);
  const lost = await taken(30, mine);
  await db.delete(user);
  expect(await state(site.key)).toEqual([0, 90]);
  // The call that was still running comes back, and its real cost counts.
  await pay(running, 20);
  expect(await state(site.key)).toEqual([20, 30]);
  // The other one never does. The next person who asks clears it, whoever that is.
  await db
    .update(holds)
    .set({ until: sql`now() - interval '1 second'` })
    .where(eq(holds.id, lost));
  await db.insert(user).values({ id: "bo", name: "Bo", email: "bo@example.com" });
  expect(await hold(db, "bo", [site], 10)).toMatchObject({ ok: true });
  expect(await state(site.key)).toEqual([50, 10]);
  expect(await db.select().from(usage)).toMatchObject([{ userId: null, cost: 30 }]);
});

test("what somebody spent stays in the books when they are gone", async () => {
  const row = { model: "m", fresh: 1, cached: 0, written: 0, output: 2, cost: 7, reported: false };
  await record(db, { ...row, userId: "ada", labels: { agent: "helper", caller: "shop" } });
  await db.delete(user);
  expect(await db.select().from(usage)).toMatchObject([{ ...row, userId: null, labels: { caller: "shop" } }]);
});

const broken = (code: string) => Object.assign(new Error("no"), { code });

test("a call that broke off after it was sent counts in full, and one that never got there is free", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  for (const [error, cost] of [
    [new DOMException("Too late", "TimeoutError"), 40],
    [new TypeError("fetch failed", { cause: broken("ECONNRESET") }), 40],
    [broken("ConnectionRefused"), 0],
    [new Error("api.example answered 503"), 0],
  ] as const) {
    await db.delete(usage);
    await db.delete(windows);
    expect(await payFor(db, "ada", "ear", 40, () => Promise.reject(error), { limits: both })).toMatchObject({
      ok: false,
    });
    expect(await db.select().from(usage)).toMatchObject([{ cost, guessed: cost, failed: true, reported: false }]);
    expect(await state(day.key)).toEqual([cost, 0]);
  }
  log.mockRestore();
});

test("money that comes back after its limit was deleted is still in the books, and nothing breaks", async () => {
  const id = await taken(60);
  await db.delete(windows);
  await pay(id, 25);
  expect(await db.$count(holds)).toBe(0);
  expect(await state(day.key)).toBeUndefined();
});
