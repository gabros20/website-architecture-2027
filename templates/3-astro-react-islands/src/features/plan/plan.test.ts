import { describe, expect, test } from "bun:test";
import { changeDays, emptyPlan, parsePlan, toggle, totals } from "./plan.ts";

const items = [
  { id: "press", day: 16, weight: 4.5 },
  { id: "cutter", day: 8, weight: 0.5 },
];

describe("plan", () => {
  test("adds a machine, and removes it the second time", () => {
    const once = toggle(emptyPlan, "press");
    expect(once.picked).toEqual(["press"]);
    expect(toggle(once, "press").picked).toEqual([]);
  });

  test("keeps the days between 1 and 30", () => {
    expect(changeDays(emptyPlan, -9).days).toBe(1);
    expect(changeDays(emptyPlan, 99).days).toBe(30);
  });

  test("adds up cost over the days, and weight once", () => {
    const plan = { picked: ["press", "cutter", "gone"], days: 3 };
    expect(totals(plan, items)).toEqual({ count: 2, cost: 72, weight: 5 });
  });

  test.each([null, "", "nonsense", "[]", '{"picked":"x","days":2}'])("reads %p as an empty plan", (text) => {
    expect(parsePlan(text)).toEqual(emptyPlan);
  });
});
