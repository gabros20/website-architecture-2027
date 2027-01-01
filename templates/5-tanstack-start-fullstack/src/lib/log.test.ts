import { expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import { openPglite } from "../server/pglite.server.ts";
import { session, user } from "../server/schema.ts";
import { cleanLogs, forLog, requestForLog } from "./log.server.ts";

const thrown = (work: PromiseLike<unknown>) =>
  work.then(
    () => undefined,
    (error: unknown) => error as Error,
  );

test("the log says which query failed and why, without the values of the visitor", async () => {
  const db = await openPglite("memory");
  const ada = { id: "ada", name: "Ada", email: "ada@example.com" };
  await db.insert(user).values(ada);
  const twice = await thrown(db.insert(user).values({ ...ada, id: "ada-2" }));
  expect(String(twice)).toContain("ada@example.com"); // what Drizzle would write
  const said = String(forLog(twice));
  expect(said).toContain('insert into "user"');
  expect(said).toContain("duplicate key");
  expect(said).toContain("session.js"); // where
  expect(said).not.toContain("ada@example.com");

  // The login service logs the message alone.
  const found = db.select().from(session).where(eq(session.token, "secret-token")).toSQL();
  expect(forLog(`Failed query: ${found.sql}\nparams: ${found.params.join()}`)).not.toContain("secret-token");
});

test("a visitor who types a line like in a stack, or 100,000 empty ones, gets nothing into the log and stops nobody", () => {
  const stack = "\n    at save (/app/store.mjs:1:1)\n    at async run (/app/run.mjs:2:2)";
  const said = (typed: string) => {
    const message = `Failed query: insert into "notes" values ($1)\nparams: ${typed}`;
    return forLog(Object.assign(new Error(message), { stack: `Error: ${message}${stack}` }));
  };
  const clean = `Error: Failed query: insert into "notes" values ($1)${stack}`;
  expect(said("Look:\n    at home (my street 5)\nmy secret")).toBe(clean);
  const start = performance.now();
  expect(said(`${"\n".repeat(100_000)}x`)).toBe(clean);
  expect(performance.now() - start).toBeLessThan(500);
});

test("everything else is logged as it is", () => {
  expect(forLog("Invalid password")).toBe("Invalid password");
  expect(forLog({ status: 429 })).toEqual({ status: 429 });
});

test("it holds for everything written as an error, whoever writes it", () => {
  const write = spyOn(console, "error").mockImplementation(() => undefined);
  const spy = console.error;
  cleanLogs();
  console.error("⨯", "Failed query: select 1\nparams: secret-token");
  console.error = spy;
  expect(write.mock.calls).toEqual([["⨯", "Failed query: select 1"]]);
  write.mockRestore();
});

const line = (path: string, headers: Record<string, string> = {}) =>
  requestForLog("GET", path, (name) => headers[name]);

test("the line of a request has its number, and nothing that opens a link from a mail", () => {
  const number = "c3eec35b-2845-48da-91b4-3e4dd0feb4d9";
  expect(line("/account", { "x-request-id": number })).toBe(`GET /account (${number})`);
  expect(line("/new-password?token=secret")).toBe("GET /new-password* (no number)");
  expect(line(`/booking/${number}abcdefghijklmnopqrstuv`)).toBe("GET /booking/* (no number)");
  expect(line("/", { "x-vercel-id": "fra1::iad1::x7k2p-1798768226444-0f1e2d3c" })).toContain("(fra1::iad1::x7k2p");
  // Without a proxy a visitor can send one.
  expect(line("/", { "x-request-id": "1) GET /admin (2" })).toBe("GET / (no number)");
});
