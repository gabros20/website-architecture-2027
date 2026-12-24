import { expect, test } from "bun:test";
import { between, parts, scale, shownLabels } from "./scale.ts";

const of = (...values: (number | null)[]) => [{ values }];

test("bars begin at zero, a line only when that doesn't press it flat", () => {
  expect(between(of(3, 5), true)).toEqual([0, 5]);
  expect(between(of(-3, -5), true)).toEqual([-5, 0]);
  expect(between(of(1, 5), false)).toEqual([0, 5]);
  expect(between(of(98, 100), false)).toEqual([98, 100]);
  for (const flat of [of(), of(null), of(0, 0), of(7, 7), of(-7)]) {
    const [low, high] = between(flat, false);
    expect(high).toBeGreaterThan(low);
  }
});

test("the axis has round numbers around everything", () => {
  expect(scale(0, 5)).toEqual([0, 2, 4, 6]);
  expect(scale(98, 100)).toEqual([98, 98.5, 99, 99.5, 100]);
  expect(scale(-3, 7)).toEqual([-5, -2.5, 0, 2.5, 5, 7.5]);
  for (const [low, high] of [
    [0, 0.3],
    [0, 1e9],
    [-1e-7, 1e-7],
    [1234, 98765],
    [0.1, 0.2],
  ] as const) {
    const ticks = scale(low, high);
    expect(ticks[0]).toBeLessThanOrEqual(low);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(high);
    expect(ticks.length).toBeGreaterThan(2);
    expect(ticks.length).toBeLessThan(8);
  }
});

test("a line stops at an unknown value", () => {
  expect(parts([1, null, 2, 3, null])).toEqual([
    [[0, 1]],
    [
      [2, 2],
      [3, 3],
    ],
  ]);
  expect(parts([null])).toEqual([]);
});

test("labels never stand too close", () => {
  expect(shownLabels(["a"])).toEqual([0]);
  expect(shownLabels(["a", "b"])).toEqual([0, 1]);
  const days = Array.from({ length: 31 }, (_, i) => `Dec ${i + 1}`);
  const shown = shownLabels(days);
  expect(shown[0]).toBe(0);
  expect(shown.at(-1)).toBe(30);
  expect(shown.length).toBeLessThanOrEqual(5);
  for (const [i, place] of shown.entries()) if (i) expect(place - shown[i - 1]!).toBeGreaterThanOrEqual(5);
  expect(shownLabels(["A very long name for a label indeed", "b", "c"])).toEqual([0, 2]);
});
