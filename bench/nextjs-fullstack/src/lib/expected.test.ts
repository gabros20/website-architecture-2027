import { expect, test } from "bun:test";
import { Expected, forVisitors } from "./expected.ts";

test("a database error never reaches the browser", () => {
  const shown = forVisitors(new Error('insert into "user" failed', { cause: new Error("password=secret") })) as Error;
  expect(shown.message).toStartWith("Something went wrong");
  expect(shown.cause).toBeUndefined();
});

test("a message written for visitors does, and so does a redirect", () => {
  const taken = new Expected("One of these days is taken.");
  const redirect = new Response(null, { status: 307 });
  expect(forVisitors(taken)).toBe(taken);
  expect(forVisitors(redirect)).toBe(redirect);
});
