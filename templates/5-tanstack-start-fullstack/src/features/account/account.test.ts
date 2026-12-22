import { expect, test } from "bun:test";
import { NewAccount, NextPage } from "./account.ts";

test.each([
  "//evil.example",
  "https://evil.example",
  "/\\evil.example",
  "/hu//evil.example",
  "/hu/\\evil.example",
  "javascript:alert(1)",
  "",
  7,
])("%p is not a page to continue to", (next) => expect(NextPage.parse({ next })).toEqual({ next: undefined }));

test("a page on this site is", () => {
  expect(NextPage.parse({ next: "/tools/cylinder-press?x=1" })).toEqual({ next: "/tools/cylinder-press?x=1" });
});

test("a page in another language is too", () => {
  expect(NextPage.parse({ next: "/hu/tools" })).toEqual({ next: "/hu/tools" });
});

test("a short password is refused", () => {
  const account = { name: "Ada", email: "ada@example.com" };
  expect(NewAccount.safeParse({ ...account, password: "short" }).success).toBe(false);
  expect(NewAccount.safeParse({ ...account, password: "long enough" }).success).toBe(true);
});
