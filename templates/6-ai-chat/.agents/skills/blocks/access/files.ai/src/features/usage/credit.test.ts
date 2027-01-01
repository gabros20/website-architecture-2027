import { beforeEach, expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import type { Db } from "../../server/db.server.ts";
import { give, left as creditsLeft } from "../access/store.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "./cost.ts";
import { CREDIT } from "./credit.server.ts";
import { limitsOf } from "./limits.ts";
import { holdInLine, settle } from "./store.server.ts";

let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

const ask = async (amount: number) => holdInLine(db, "ada", await limitsOf(db, "ada"), amount);
const pay = async (amount: number, cost = amount) => {
  const held = await ask(amount);
  if (held.ok) await db.transaction((tx) => settle(tx, held.id, cost));
  return held.ok;
};
const credits = () => creditsLeft(db, "user:ada", "answers");

test("credits pay when the limit is full, as many as the next call needs, and not before", async () => {
  await give(db, "stripe:cs_1", "user:ada", { credits: { answers: 5 } });
  expect(await pay(DOLLAR)).toBe(true);
  expect(await credits()).toBe(5);
  expect(await pay(CREDIT * 1.5, CREDIT * 0.5)).toBe(true);
  expect(await credits()).toBe(3);
  // One and a half are left of these two.
  expect(await pay(CREDIT * 1.5)).toBe(true);
  expect(await credits()).toBe(3);
  expect(await pay(CREDIT * 4)).toBe(false);
  expect(await credits()).toBe(3);
  expect(await pay(CREDIT * 3)).toBe(true);
  expect([await credits(), await pay(1)]).toEqual([0, false]);
});

test("a provider that is down costs no credit, and the next answer uses what is there", async () => {
  await give(db, "stripe:cs_1", "user:ada", { credits: { answers: 1 } });
  await pay(DOLLAR);
  for (const cost of [0, 0, CREDIT]) expect(await pay(CREDIT, cost)).toBe(true);
  expect(await pay(CREDIT)).toBe(false);
});

test("two at the same moment take what both need, and none twice", async () => {
  await give(db, "stripe:cs_1", "user:ada", { credits: { answers: 3 } });
  await pay(DOLLAR);
  const both = await Promise.all([ask(CREDIT), ask(CREDIT)]);
  // Nobody who has credits waits for an answer of their own to end.
  expect(both.map(({ ok }) => ok)).toEqual([true, true]);
  expect(await credits()).toBe(1);
});

test("credits don't get past the limit that everybody shares", async () => {
  await give(db, "stripe:cs_1", "user:ada", { credits: { answers: 1000 } });
  await pay(DOLLAR);
  expect(await pay(DOLLAR * 48)).toBe(true);
  expect(await pay(DOLLAR * 2)).toBe(false);
});
