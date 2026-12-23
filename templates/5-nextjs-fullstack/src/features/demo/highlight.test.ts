import { expect, test } from "bun:test";
import { highlight } from "./highlight.ts";

const only = (kind: string, code: string) =>
  highlight(code)
    .filter((piece) => piece.kind === kind)
    .map((piece) => piece.text);

test("the pieces add up to the same code, and each knows where it starts", () => {
  const code = "/** Adds. */\nexport const add = (a: Map<string, X>) => `${a.b(1)} it's <b> ${2}`; // 'done\n";
  const pieces = highlight(code);
  expect(pieces.map((piece) => piece.text).join("")).toBe(code);
  for (const { text, at } of pieces) expect(code.startsWith(text, at)).toBe(true);
});

test("every kind is found", () => {
  const code = 'const url = open("https://x.example", 15_000, null); // const';
  expect(only("key", code)).toEqual(["const", "="]);
  expect(only("call", code)).toEqual(["open"]);
  expect(only("string", code)).toEqual(['"https://x.example"']);
  expect(only("value", code)).toEqual(["15_000", "null"]);
  expect(only("comment", code)).toEqual(["// const"]);
});

test("a template keeps the code inside it", () => {
  expect(only("string", "call(`/loans/${id}`, { a: `b` })")).toEqual(["`/loans/", "`", "`b`"]);
});

test("a division is no regular expression", () => {
  expect(only("string", "Math.ceil(pages / 4) + (a / b)")).toEqual([]);
  expect(only("string", "z.string().regex(/^[a-z/]+$/),")).toEqual(["/^[a-z/]+$/"]);
});

test("a name that looks like a keyword stays a name", () => {
  expect(only("key", "load().catch(run)")).toEqual([]);
  expect(only("key", "const a = { default: [...this.all] }")).toEqual(["const", "=", "..."]);
});

test("a type in angle brackets is no tag, a word in a page is no keyword", () => {
  expect(only("tag", "let a: Promise<string>")).toEqual([]);
  const page = '<p id="x">Made for you, it\'s in here</p>';
  expect(only("tag", page)).toEqual(["p", "p"]);
  expect(only("value", page)).toEqual(["id"]);
  expect(only("key", page)).toEqual([]);
});
