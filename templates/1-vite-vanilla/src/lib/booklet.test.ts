import { describe, expect, test } from "bun:test";
import { address, parse, sheetOf, sheets, start } from "./booklet.ts";

describe("booklet", () => {
  test("puts the last page next to the first", () => {
    expect(sheets(8)).toEqual([
      { front: [8, 1], back: [2, 7] },
      { front: [6, 3], back: [4, 5] },
    ]);
  });

  test("adds empty pages at the end when the number does not divide by four", () => {
    expect(sheets(6)).toEqual([
      { front: [null, 1], back: [2, null] },
      { front: [6, 3], back: [4, 5] },
    ]);
  });

  test("uses every page once, whatever the length", () => {
    for (let pages = 4; pages <= 64; pages++) {
      const used = sheets(pages).flatMap((s) => [...s.front, ...s.back]);
      const numbers = used.filter((n) => n !== null).toSorted((a, b) => a - b);
      expect(numbers).toEqual(Array.from({ length: pages }, (_, i) => i + 1));
      expect(used.length % 4).toBe(0);
    }
  });

  test("knows the sheet of a page", () => {
    for (const [i, sheet] of sheets(24).entries())
      for (const page of [...sheet.front, ...sheet.back]) expect(sheetOf(page!, 24)).toBe(i);
  });

  test("reads its own address", () => {
    expect(parse(address({ pages: 24, paper: "a3" }))).toEqual({ pages: 24, paper: "a3" });
  });

  test.each(["", "?pages=lots", "?pages=<b>&paper=a9"])("reads %p as the booklet it starts with", (search) => {
    expect(parse(search)).toEqual(start);
  });

  test("keeps the pages between 4 and 64", () => {
    expect([parse("?pages=-3").pages, parse("?pages=9999").pages]).toEqual([4, 64]);
  });
});
