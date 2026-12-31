import { beforeAll, beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { hold } from "../holds/store.server.ts";
import { claims } from "../holds/tables.server.ts";
import type { Offer } from "./offers.ts";
import { freeTimes, isOffered } from "./times.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(claims);
});

const needs = [{ key: "person:anna" }];
const always = { mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]] } as Offer["hours"];
const everyDay: Offer["hours"] = { ...always, thu: always.mon!, fri: always.mon!, sat: always.mon!, sun: always.mon! };
const offer: Offer = {
  needs,
  minutes: 60,
  zone: "Europe/Budapest",
  hours: everyDay,
  notice: 0,
  ahead: 400,
  locale: "en",
};
const clock = (moment: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(moment);

for (const zone of ["Europe/Budapest", "America/New_York", "Asia/Kolkata", "Australia/Lord_Howe"])
  test(`nine o'clock is nine o'clock all year in ${zone}`, async () => {
    const times = await freeTimes(db, { ...offer, zone });
    expect(times.length).toBeGreaterThan(399 * 8);
    const first = new Set(times.map((time) => clock(time, zone)));
    expect([...first].toSorted()).toEqual(["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"]);
  });

test("a night over midnight, and the hour that the clocks skip", async () => {
  const night: Offer["hours"] = Object.fromEntries(Object.keys(everyDay).map((day) => [day, [["22:00", "26:00"]]]));
  const times = await freeTimes(db, { ...offer, hours: night });
  const seen = times.map((time) => clock(time, offer.zone));
  // In autumn there are two hours that begin at two. It is open until the second one.
  expect(seen.filter((time) => time === "02:00").length).toBeLessThanOrEqual(2);
  expect([...new Set(seen)].filter((time) => time !== "02:00").toSorted()).toEqual([
    "00:00",
    "01:00",
    "22:00",
    "23:00",
  ]);
  expect(new Set(times.map(Number)).size).toBe(times.length);
});

test("what is taken is not on offer, and the break after it neither", async () => {
  const withBreak = { ...offer, gap: 15, step: 15 };
  const [first] = await freeTimes(db, withBreak);
  const at = (minutes: number) => new Date(first!.getTime() + minutes * 60_000);
  const holder = crypto.randomUUID();
  await hold(db, holder, needs, { starts: first!, ends: at(75) });
  expect(await isOffered(db, withBreak, first!)).toBe(false);
  expect(await isOffered(db, withBreak, at(60))).toBe(false);
  expect(await isOffered(db, withBreak, at(75))).toBe(
    clock(at(75), offer.zone) <= "16:00" && clock(at(75), offer.zone) >= "09:00",
  );
  expect(await isOffered(db, withBreak, first!, holder)).toBe(true);
});

test("only what we offer can be booked: not a time in between, too soon or too far", async () => {
  const [first] = await freeTimes(db, offer);
  expect(await isOffered(db, offer, first!)).toBe(true);
  expect(await isOffered(db, offer, new Date(first!.getTime() + 60_000))).toBe(false);
  expect(await isOffered(db, offer, new Date(first!.getTime() - 366 * 86_400_000))).toBe(false);
  expect(await isOffered(db, { ...offer, notice: 24 * 30 }, first!)).toBe(false);
  expect(await isOffered(db, { ...offer, ahead: 1 }, new Date(first!.getTime() + 5 * 86_400_000))).toBe(false);
});
