import { expect, test } from "bun:test";
import { nextTime, Plan, type Repeat } from "./when.ts";

const budapest = (start: string, repeat: Repeat, time = "08:00") => ({ start, time, repeat, zone: "Europe/Budapest" });
/** The next times, one after the other. */
function times(plan: Parameters<typeof nextTime>[0], after: string, n = 3) {
  const all: (string | undefined)[] = [];
  let at: Date | null = new Date(after);
  while (at && all.length < n) all.push((at = nextTime(plan, at))?.toISOString().slice(0, 16));
  return all;
}

test("repeats like a calendar", () => {
  const now = "2026-12-24T12:00:00Z"; // a Thursday
  expect(times(budapest("2026-12-24", "day"), now, 2)).toEqual(["2026-12-25T07:00", "2026-12-26T07:00"]);
  expect(times(budapest("2026-12-24", "weekdays"), now)).toEqual([
    "2026-12-25T07:00",
    "2026-12-28T07:00",
    "2026-12-29T07:00",
  ]);
  expect(times(budapest("2026-12-18", "week"), now, 2)).toEqual(["2026-12-25T07:00", "2027-01-01T07:00"]);
  expect(times(budapest("2027-01-31", "month"), now)).toEqual([
    "2027-01-31T07:00",
    "2027-02-28T07:00",
    "2027-03-31T06:00",
  ]);
});

test("happens once, and never in the past", () => {
  expect(times(budapest("2026-12-24", "once", "13:30"), "2026-12-24T12:00:00Z")).toEqual([
    "2026-12-24T12:30",
    undefined,
  ]);
  expect(nextTime(budapest("2026-12-24", "once"), new Date("2026-12-24T12:00:00Z"))).toBeNull();
  // It begins later than the month that we look ahead.
  expect(times(budapest("2027-06-01", "day"), "2026-12-24T12:00:00Z", 1)).toEqual(["2027-06-01T06:00"]);
});

test("stays at the same time on the wall when the clocks change", () => {
  const daily = budapest("2027-03-01", "day");
  expect(times(daily, "2027-03-26T12:00:00Z", 2)).toEqual(["2027-03-27T07:00", "2027-03-28T06:00"]);
  // 02:30 doesn't exist that night. It happens all the same, and only once.
  expect(times(budapest("2027-03-01", "day", "02:30"), "2027-03-27T12:00:00Z", 2)).toEqual([
    "2027-03-28T01:30",
    "2027-03-29T00:30",
  ]);
  // 02:30 is there twice that night.
  expect(times(budapest("2027-10-01", "day", "02:30"), "2027-10-30T12:00:00Z", 2)).toEqual([
    "2027-10-31T01:30",
    "2027-11-01T01:30",
  ]);
});

test("knows the day on the other side of the world", () => {
  const after = "2026-12-24T12:00:00Z";
  const plan = { start: "2026-12-25", time: "00:15", repeat: "day" as const };
  expect(times({ ...plan, zone: "Pacific/Auckland" }, after, 1)).toEqual(["2026-12-25T11:15"]);
  expect(times({ ...plan, zone: "America/Los_Angeles" }, after, 1)).toEqual(["2026-12-25T08:15"]);
});

test("refuses days and times that don't exist", () => {
  const good = { start: "2026-12-24", time: "08:00", repeat: "day" };
  for (const [change, ok] of [
    [{}, true],
    [{ start: "2027-02-30" }, false],
    [{ start: "2027-13-01" }, false],
    [{ time: "24:00" }, false],
    [{ time: "8:00" }, false],
  ] as const)
    expect(Plan.safeParse({ ...good, ...change }).success).toBe(ok);
});
