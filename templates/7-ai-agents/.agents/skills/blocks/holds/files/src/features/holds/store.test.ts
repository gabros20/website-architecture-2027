import { beforeAll, beforeEach, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { hold, isFree, letGo, type Need } from "./store.server.ts";
import { claims, things } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(claims);
  await db.delete(things);
});

const [ada, ben, eve] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
const time = (clock: string) => new Date(`2027-05-03T${clock}:00Z`);
const from = (starts: string, ends: string) => ({ starts: time(starts), ends: time(ends) });
const anna: Need[] = [{ key: "person:anna" }];
const moment = (clock: string) => sql`${time(clock).toISOString()}::timestamptz`;
const free = async (needs: Need[], starts: string, ends: string, except?: string) => {
  const [row] = await db
    .select({ free: sql<boolean>`${isFree(needs, moment(starts), moment(ends), except)}` })
    .from(sql`(select 1) one`);
  return row!.free;
};

test("whoever comes second is told so, and the next one may begin when the first one ends", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  await expect(hold(db, ben, anna, from("09:30", "10:30"))).rejects.toThrow("taken");
  await expect(hold(db, ben, anna, from("08:00", "12:00"))).rejects.toThrow("taken");
  await hold(db, ben, anna, from("10:00", "11:00"));
  expect(await free([{ key: "person:ben" }], "09:00", "10:00")).toBe(true);
  await hold(db, eve, [{ key: "person:ben" }], from("09:00", "10:00"));
  expect(await db.$count(claims)).toBe(3);
});

test("the database refuses it too, when somebody writes past this function", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  const [thing] = await db.select().from(things);
  const past = db.insert(claims).values({ thingId: thing!.id, unit: 1, holder: ben, ...from("09:59", "10:30") });
  const error = await past.then(
    () => null,
    (e: Error) => String(e.cause),
  );
  expect(error).toContain("one_at_a_time");
});

test("of several, each gets one until none is left", async () => {
  const drill = { key: "tool:drill", units: 3 };
  await hold(db, ada, [{ ...drill, count: 2 }], from("09:00", "12:00"));
  expect(await free([{ ...drill, count: 2 }], "11:00", "13:00")).toBe(false);
  await expect(hold(db, ben, [{ ...drill, count: 2 }], from("11:00", "13:00"))).rejects.toThrow("taken");
  await hold(db, ben, [drill], from("11:00", "13:00"));
  expect(await free([drill], "11:00", "12:00")).toBe(false);
  expect(await free([drill], "12:00", "13:00")).toBe(true);
  expect(new Set((await db.select().from(claims)).map((one) => one.unit))).toEqual(new Set([1, 2, 3]));
});

test("two things together, or none of them", async () => {
  const both = [...anna, { key: "room:2" }];
  await hold(db, ada, [{ key: "room:2" }], from("09:00", "10:00"));
  await expect(hold(db, ben, both, from("09:00", "10:00"))).rejects.toThrow("taken");
  expect(await free(anna, "09:00", "10:00")).toBe(true);
  await hold(db, ben, both, from("10:00", "11:00"));
  expect(await free(anna, "10:00", "11:00")).toBe(false);
});

test("a move by half an hour doesn't stand in its own way, and a refused one changes nothing", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  expect(await free(anna, "09:30", "10:30")).toBe(false);
  expect(await free(anna, "09:30", "10:30", ada)).toBe(true);
  await hold(db, ada, anna, from("09:30", "10:30"));
  await hold(db, ben, anna, from("08:30", "09:30"));
  await expect(hold(db, ada, anna, from("09:00", "10:00"))).rejects.toThrow("taken");
  expect(await free(anna, "09:30", "10:30", ben)).toBe(false);
  // To another person: Anna is free again.
  await hold(db, ada, [{ key: "person:ben" }], from("09:30", "10:30"));
  expect(await free(anna, "09:30", "10:30")).toBe(true);
});

test("what was kept only for a while can go to somebody else, and then the first one hears it", async () => {
  const soon = new Date(Date.now() + 60_000);
  await hold(db, ada, anna, { ...from("09:00", "10:00"), until: soon });
  await expect(hold(db, ben, anna, from("09:00", "10:00"))).rejects.toThrow("taken");
  await db.update(claims).set({ until: sql`now() - interval '1 second'` });
  expect(await free(anna, "09:00", "10:00")).toBe(true);
  // Paid late, and nobody else wanted it.
  await hold(db, ada, anna, from("09:00", "10:00"));
  expect(await free(anna, "09:00", "10:00")).toBe(false);
  // Paid late, and somebody else was faster.
  await hold(db, ada, anna, { ...from("09:00", "10:00"), until: soon });
  await db.update(claims).set({ until: sql`now() - interval '1 second'` });
  await hold(db, ben, anna, from("09:30", "10:30"));
  await expect(hold(db, ada, anna, from("09:00", "10:00"))).rejects.toThrow("taken");
});

test("zero, less than nothing and halves are no number of things", async () => {
  for (const wrong of [{ count: 0 }, { count: -1 }, { units: 0 }, { count: 0.5 }]) {
    const needs = [{ key: "tool:drill", units: 3, ...wrong }];
    expect(() => hold(db, ada, needs, from("09:00", "10:00"))).toThrow("Not a number of tool:drill");
    expect(() => isFree(needs, moment("09:00"), moment("10:00"))).toThrow("Not a number of tool:drill");
  }
  expect(await db.$count(claims)).toBe(0);
});

test("given back is free, and a holder without anything is no problem", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  await letGo(db, ada);
  await letGo(db, eve);
  expect(await free(anna, "09:00", "10:00")).toBe(true);
  await expect(hold(db, ada, anna, from("10:00", "09:00"))).rejects.toThrow();
});

/** From three in the afternoon to eleven in the morning, and four hours of cleaning. */
const nights = (first: number, last: number) => ({
  starts: new Date(Date.UTC(2027, 6, first, 13)),
  ends: new Date(Date.UTC(2027, 6, last, 13)),
});
const drills = (count: number) => [{ key: "tool:drill", units: 5, count }];

test("the same for nights and days: a house with rooms, and tools that are lent out", async () => {
  const rooms = ["room:1", "room:2", "room:3"].map((key) => ({ key }));
  await hold(db, crypto.randomUUID(), [rooms[1]!], nights(10, 12));
  await expect(hold(db, crypto.randomUUID(), rooms, nights(11, 15))).rejects.toThrow("taken");
  // The next guests arrive on the day when the others leave.
  await hold(db, crypto.randomUUID(), rooms, nights(12, 15));
  await expect(hold(db, crypto.randomUUID(), [rooms[0]!], nights(14, 16))).rejects.toThrow("taken");
  await hold(db, crypto.randomUUID(), drills(3), nights(1, 8));
  await expect(hold(db, crypto.randomUUID(), drills(3), nights(5, 6))).rejects.toThrow("taken");
  await hold(db, crypto.randomUUID(), drills(2), nights(5, 6));
});
