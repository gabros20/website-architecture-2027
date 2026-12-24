import { expect, test } from "bun:test";
import { missing } from "./exact.ts";

const said = [
  "Hello! The invoice is INV-2093-B, and we paid 1,249.50 € on 3 March. Nice weather.",
  "1. Write to ada@example.com\n2. The path is src/server/db.server.ts",
  "We are 4 people. Thanks!",
];

test("finds the sentences whose exact words are not in the notes, in the order they were said", () => {
  expect(missing(said, "Invoice INV-2093-B was paid: 1,249.50 € on 3 March.")).toEqual([
    "Write to ada@example.com",
    "The path is src/server/db.server.ts",
    "We are 4 people.",
  ]);
  expect(missing(said, "INV-2093 paid 1,249.5 € on 3 March")[0]).toContain("INV-2093-B, and we paid 1,249.50 €");
  expect(missing(["Nothing exact here.", "3. "], "")).toEqual([]);
});

test("says everything once, and keeps the newest when there is no room", () => {
  expect(missing(["Room 12.", "Room 12 again."], "")).toEqual(["Room 12 again."]);
  const many = Array.from({ length: 100 }, (_, i) => `Number ${i + 100}.`);
  expect(missing(many, "", 100)).toEqual(many.slice(-9));
});

test("a long line gives only what stands around the exact word", () => {
  const line = `${"word ".repeat(400)}#7f3a9 ${"word ".repeat(400)}`;
  const [found] = missing([line], "");
  expect(found).toContain("#7f3a9");
  expect(found!.length).toBeLessThanOrEqual(200);
});
