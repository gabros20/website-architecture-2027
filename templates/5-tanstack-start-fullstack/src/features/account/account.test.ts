import { expect, test } from "bun:test";
import { isAuthCall, NewAccount, NextPage } from "./account.ts";

test.each([
  "//evil.example",
  "https://evil.example",
  "/\\evil.example",
  "/hu//evil.example",
  "/hu/\\evil.example",
  "javascript:alert(1)",
  // Browsers drop tabs and line breaks from an address, so these are "//evil.example" too.
  "/\t/evil.example",
  "/\n/evil.example",
  "/hu\t//evil.example",
  "/\t\\evil.example",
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

const isCall = (path: string) => isAuthCall(`https://site.example/api/auth/${path}`);

test("only the addresses this site uses reach the login service", () => {
  expect(["sign-in/email", "sign-up/email", "sign-out", "sign-out?x=1"].every(isCall)).toBe(true);
  expect(["made-up-1", "sign-out/2", "list-sessions", "update-user", ""].some(isCall)).toBe(false);
});
