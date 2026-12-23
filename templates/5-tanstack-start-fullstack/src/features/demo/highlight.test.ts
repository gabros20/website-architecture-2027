import { expect, test } from "bun:test";
import { highlight } from "./highlight.ts";

const only = (kind: string, code: string) =>
  highlight(code)
    .filter((piece) => piece.kind === kind)
    .map((piece) => piece.text);

test("the pieces add up to the same code", () => {
  const code = "/** Adds. */\nexport const add = (a: Map<string, X>) => `${a} it's <b>`; // 'done\n";
  expect(
    highlight(code)
      .map((piece) => piece.text)
      .join(""),
  ).toBe(code);
});

test("keywords, strings and comments get their kind", () => {
  const code = 'const url = "https://x.example"; // const';
  expect(only("key", code)).toEqual(["const"]);
  expect(only("string", code)).toEqual(['"https://x.example"']);
  expect(only("comment", code)).toEqual(["// const"]);
});

test("a name that looks like a keyword stays plain", () => {
  expect(only("key", "load().catch(() => null)")).toEqual(["null"]);
  expect(only("key", "const a = { default: [...this.all] }")).toEqual(["const", "this"]);
});

test("a type in angle brackets is no tag, a word in a page is no keyword", () => {
  expect(only("key", "let a: Promise<string>")).toEqual(["let"]);
  expect(only("key", '<p id="x">Made for you, it\'s in here</p>')).toEqual(["<p", "</p"]);
});
