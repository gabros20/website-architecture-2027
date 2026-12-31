import { expect, test } from "bun:test";
import { en } from "../words/en.ts";
import { Expected, forVisitors } from "./expected.ts";

test("a database error never reaches the browser", () => {
  const shown = forVisitors(new Error('insert into "user" failed', { cause: new Error("password=secret") })) as Error;
  expect(shown.message).toBe("internal");
  expect(en.problems.internal).toStartWith("Something went wrong");
  expect(shown.cause).toBeUndefined();
});

test("whatever else somebody throws doesn't either", () => {
  for (const thrown of ["password=secret", { query: "insert into user", isNotFound: "no" }, null, undefined, 503])
    expect((forVisitors(thrown) as Error).message).toBe("internal");
});

test("a message written for visitors does, and so does a redirect", () => {
  const taken = new Expected("signInFirst");
  const redirect = new Response(null, { status: 307 });
  expect(forVisitors(taken)).toBe(taken);
  expect(forVisitors(redirect)).toBe(redirect);
  const missing = { isNotFound: true };
  expect(forVisitors(missing)).toBe(missing);
});
