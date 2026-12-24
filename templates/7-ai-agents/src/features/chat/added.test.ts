import { expect, test } from "bun:test";
import { asked, filesIn } from "./added.ts";
import { clockIn, isZone, nowIn } from "./now.ts";

test("a question brings its files and the time, and its words stay alone", () => {
  expect(asked("Hello")).toEqual({ role: "user", content: "Hello" });
  const file = { file: "1", name: "a.pdf", pages: 2 };
  const both = asked("Hello", [file], "Europe/Budapest").content as { text: string }[];
  expect(both[0]!.text).toBe("Hello");
  expect(both[2]!.text).toMatch(/^Asked on \w+day, \d{4}-\d\d-\d\d, \d\d:\d\d \(Europe\/Budapest\)$/);
  expect(filesIn(asked("Hello", [file], "UTC"))).toEqual(["a.pdf"]);
  expect(filesIn(asked("Hello", [], "UTC"))).toBeUndefined();
});

test("knows the day somewhere else", () => {
  const at = new Date("2026-12-31T23:30:00Z");
  expect(nowIn("Europe/Budapest", at)).toBe("Friday, 2027-01-01, 00:30 (Europe/Budapest)");
  expect(clockIn("America/New_York", at)).toEqual({ weekday: "Thursday", date: "2026-12-31", time: "18:30" });
  expect(["Europe/Budapest", "UTC", "Mars/Base", ""].map(isZone)).toEqual([true, true, false, false]);
});
