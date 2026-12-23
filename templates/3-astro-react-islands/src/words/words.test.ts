import { expect, test } from "bun:test";
import { en } from "./en.ts";
import { fill, money } from "./format.ts";
import { hu } from "./hu.ts";

const holes = (words: object): string[] =>
  Object.entries(words).flatMap(([key, value]) =>
    typeof value === "string"
      ? (value.match(/\{\w+\}/g) ?? []).map((hole) => `${key} ${hole}`)
      : holes(value as object),
  );

test("both languages have the same {places} to fill", () => {
  expect(holes(hu).toSorted()).toEqual(holes(en).toSorted());
});

test("puts values into a sentence, and writes money the way each language does", () => {
  expect(fill("{n} left for {name}", { n: 2, name: "Ada" })).toBe("2 left for Ada");
  expect(money("en-GB", 16.5)).toBe("€16.50");
  expect(money("hu-HU", 16)).toBe("16\u00a0€");
});
