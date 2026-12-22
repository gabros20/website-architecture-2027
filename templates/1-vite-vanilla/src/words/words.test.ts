import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { languages, words } from "./index.ts";

const root = join(import.meta.dirname, "../..");
const holes = (text: string) => text.match(/\{\w+\}/g)?.toSorted() ?? [];

describe("words", () => {
  test.each(languages)("%s has every word, with the same {places} to fill", (lang) => {
    expect(Object.keys(words[lang]).toSorted()).toEqual(Object.keys(words.en).toSorted());
    for (const [key, text] of Object.entries(words[lang])) {
      expect(text.trim(), key).not.toBe("");
      expect(holes(text), key).toEqual(holes(words.en[key as keyof typeof words.en]));
      // A word also goes into attributes, where a straight double quote would end the value.
      expect(text, key).not.toContain('"');
    }
  });

  test("every {{word}} a page asks for exists", async () => {
    const keys = new Set([...Object.keys(words.en), "lang", "at", "home", "other.lang", "other.url", "other.name"]);
    const files = [...new Bun.Glob("**/*.html").scanSync(root)].filter((f) => !/^(node_modules|dist)\//.test(f));
    expect(files.length).toBeGreaterThan(5);
    for (const file of files)
      for (const [, key] of (await Bun.file(join(root, file)).text()).matchAll(/\{\{([\w.]+)\}\}/g))
        expect(keys.has(key!), `${file} asks for ${key}`).toBe(true);
  });
});
