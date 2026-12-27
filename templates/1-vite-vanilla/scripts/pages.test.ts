import { expect, test } from "bun:test";
import { words } from "../src/words/index.ts";
import { fill } from "./pages.ts";

test("a word with a quote stays inside its attribute, and keeps its tags in the text", () => {
  const en = words.en as Record<string, string>;
  en["test.quoted"] = 'A "small" <b>shop</b> & more';
  try {
    expect(fill('<meta content="{{test.quoted}}"><p class="x">{{test.quoted}}</p>', "en")).toBe(
      '<meta content="A &quot;small&quot; <b>shop</b> & more"><p class="x">A "small" <b>shop</b> & more</p>',
    );
  } finally {
    delete en["test.quoted"];
  }
});

test("names a word that is missing", () => {
  expect(() => fill("{{not.there}}", "en")).toThrow('asks for "not.there"');
});
