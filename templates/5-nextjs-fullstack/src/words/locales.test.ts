import { expect, test } from "bun:test";
import { delocalize, localeOf, localize } from "./locales.ts";

// hungarian:start
test.each([
  ["/", "/hu"],
  ["/about", "/hu/about"],
])("%p is %p in Hungarian, and back", (path, hungarian) => {
  expect(localize(path, "hu")).toBe(hungarian);
  expect(localize(path, "en")).toBe(path);
  expect(localeOf(hungarian)).toBe("hu");
});

test("the language comes before a query", () => {
  expect(localize("/?a=1", "hu")).toBe("/hu?a=1");
  expect(localize("/sign-in?next=/hu/account", "hu")).toBe("/hu/sign-in?next=/hu/account");
});

test("taking the prefix off never makes an address of another site", () => {
  expect(delocalize("/hu/about")).toBe("/about");
  expect(delocalize("/hu")).toBe("/");
  expect(delocalize("/hu//evil.example")).toBe("/evil.example");
});

// hungarian:end
test("English has no prefix, and a page of the same name stays a page", () => {
  expect(localeOf("/")).toBe("en");
  expect(delocalize("/")).toBe("/");
  expect(localize("/about", "en")).toBe("/about");
});

test("a word that only starts like a language is a page", () => {
  expect(localeOf("/hundred")).toBe("en");
  expect(delocalize("/hundred")).toBe("/hundred");
});
