import { expect, test } from "bun:test";
import { cut } from "./cut.ts";
import { linesOf } from "./pdf.ts";

const line = (str: string, y: number, fontSize = 10) => ({ str, y, fontSize, hasEOL: true });

test("cuts at pages and headings, and remembers what stands above", () => {
  const pages = [
    "# Handbook\n\nWelcome.\n\n## Holidays\nYou get 25 days.\n\nAsk early.",
    "They end in March.\n# Money\n\nPaid monthly.",
  ];
  expect(cut(pages)).toEqual([
    { page: 1, heading: "Handbook", text: "Welcome." },
    { page: 1, heading: "Handbook > Holidays", text: "You get 25 days.\n\nAsk early." },
    { page: 2, heading: "Handbook > Holidays", text: "They end in March." },
    { page: 2, heading: "Money", text: "Paid monthly." },
  ]);
});

test("a long paragraph is cut after a sentence, and nothing is lost", () => {
  const text = Array.from({ length: 80 }, (_, i) => `Sentence number ${i} says a little.`).join(" ");
  const parts = cut([text], 300);
  expect(parts.every((p) => p.text.length <= 300 && p.text.endsWith("."))).toBe(true);
  expect(parts.map((p) => p.text).join(" ")).toBe(text);
  const solid = cut(["😀".repeat(500)], 101);
  expect(solid.map((p) => p.text).join("")).toBe("😀".repeat(500));
  expect(solid.every((p) => p.text.isWellFormed())).toBe(true);
});

test("an empty file has no pieces", () => {
  expect(cut(["", " \n\n "])).toEqual([]);
  expect(cut(["# Only a title"])).toEqual([]);
});

test("a PDF page becomes paragraphs, and its large lines become headings", () => {
  const items = [
    line("Prices", 700, 18),
    line("Ink costs 4 euros and pa-", 670),
    line("per costs 9.", 658),
    line("Delivery is free.", 620),
  ];
  expect(linesOf(items, 10)).toBe("# Prices\n\nInk costs 4 euros and paper costs 9.\n\nDelivery is free.");
});
