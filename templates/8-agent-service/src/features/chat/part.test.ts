import { expect, test } from "bun:test";
import { aboutOf } from "./part.ts";

test("says in a few words what a tool is busy with", () => {
  expect(aboutOf({ limit: 3, words: "price of ink" })).toBe("price of ink");
  expect(aboutOf({ id: "2ad3421f-95cd-40f1-8992-530a3d2be1ba", note: "Hello" })).toBe("Hello");
  expect(aboutOf({ steps: [{ click: 12 }, { type: "ink", into: 4 }, { drag: [1, 2] }] })).toBe(
    "click 12, type ink, drag",
  );
  expect(aboutOf({ files: [{ path: "a.ts", content: "x" }] })).toBe("path a.ts");
  expect(aboutOf({ limit: 3, tags: ["a"] })).toBe("");
  expect(aboutOf(undefined)).toBe("");
  expect(aboutOf({ text: "a".repeat(100) })).toHaveLength(81);
});
