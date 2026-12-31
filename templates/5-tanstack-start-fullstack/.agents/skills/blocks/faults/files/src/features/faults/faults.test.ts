import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { forget } from "../jobs/http.server.ts";
import { oldFaults } from "./keep.server.ts";
import { kindOf, readFault } from "./read.ts";
import { keepFaults, openFaults, saveFault, tellFaults } from "./store.server.ts";
import { faults } from "./tables.server.ts";

let db: Db;
let [told, asked]: [string[], number] = [[], 0];
let gone = false;
const tell = (text: string) => Promise.resolve(void told.push(text));
const log = spyOn(console, "error").mockImplementation(() => {});
const ears = keepFaults(() => {
  asked++;
  return gone ? Promise.reject(new Error("The database is gone")) : Promise.resolve(db);
});
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  [told, asked, gone] = [[], 0, false];
  log.mockClear();
  await db.delete(faults);
});
afterAll(() => {
  ears.stop();
  log.mockRestore();
});
const failure = (message: string, place = "    at pay (/app/.output/server/checkout.mjs:12:3)") =>
  Object.assign(new Error(message), {
    stack: `Error: ${message}\n    at get (/app/node_modules/x/y.js:1:1)\n${place}`,
  });

test("a long text that somebody typed stops nobody, and nothing of it stays", () => {
  const start = performance.now();
  for (const part of ["'a", `"'\``, "a-", "\n", "\n at ", "at a ", "a:/"]) {
    const found = readFault([failure(part.repeat(60_000))]);
    expect((found?.what.length ?? 0) <= 200).toBe(true);
  }
  expect(performance.now() - start).toBeLessThan(1000);
  // The quote that closes it is so far away that it's cut off.
  const { what } = readFault([failure(`No room for 'Ada ${"lives here ".repeat(200)}' today`)])!;
  expect(what).toBe("Error: No room for (…)");
});

test("an error in the log is counted by its kind, and a line isn't one", async () => {
  console.error("GET /book failed (render, 12)");
  console.error("JOB mail:", failure("The mail service answered 503"));
  for (const id of ["a1b2c3", "d4e5f6", "77"]) console.error("⨯", failure(`No order ${id}`));
  console.error(failure("No order 5", "    at refund (/app/refund.mjs:9:9)"));
  await ears.saved();
  expect(log).toHaveBeenCalledTimes(6);
  const found = (await openFaults(db)).map(({ what, place, count }) => [what, place, count]);
  expect(found).toHaveLength(2);
  expect(found).toContainEqual(["Error: No order #", "refund in refund.mjs:9:9", 1]);
  expect(found).toContainEqual(["Error: No order #", "pay in checkout.mjs:12:3", 3]);
});

test("the last reason counts, and no word of a visitor is kept", () => {
  const cause = failure('duplicate key value violates unique constraint "user_email"');
  const query = new Error('Failed query: insert into "user" values ($1)\nparams: ada@example.com', { cause });
  expect(readFault([query])!.what).toBe('Error: duplicate key value violates unique constraint "user_email"');
  const said = (message: string) => readFault([failure(message)])!.what.replace("Error: ", "");
  expect(said(`invalid input syntax for type uuid: "I am Ada"`)).toBe("invalid input syntax for type uuid: (…)");
  expect(said("ada@example.com can't pay, and Ben doesn't")).toBe("(address) can't pay, and Ben doesn't");
  expect(said("https://pay.example/x?key=1 answered 503 after 1200 ms")).toBe("(link) answered 503 after # ms");
  expect(said("Cannot read properties of null (reading 'total')")).toContain("(reading 'total')");
  expect(readFault([new DOMException("The visitor left", "AbortError")])).toBeNull();
  // The next release has it in another line and another file.
  const moved = failure("no", "    at pay (/app/.output/server/checkout-b7.mjs:99:1)");
  expect(readFault([moved])!.key).toBe(readFault([failure("no")])!.key);
});

test("what is told has no word that somebody could have typed", async () => {
  for (const [text, kind] of [
    ["TypeError: Ada Kern has no order", "TypeError"],
    ["StripeError: Stripe answered 503 (api_error)", "StripeError 503"],
    ["Error: connect ECONNREFUSED 10.0.0.1", "Error ECONNREFUSED"],
    ["Ada Kern, 12 Main Street", "Error"],
    ["", "Error"],
  ] as const)
    expect(kindOf(text)).toBe(kind);
  console.error(failure("No room for Ada Kern of Budapest"));
  await ears.saved();
  await tellFaults(db, tell);
  expect(told[0]).toContain("Error, at pay in checkout.mjs");
  expect(told[0]).not.toMatch(/Ada|Budapest/);
});

test("a flood is a number, and the database hardly notices", async () => {
  for (let n = 0; n < 5000; n++) console.error(failure("no"));
  ears.placed(failure("no"), "GET /pay");
  ears.placed(failure("another"), "GET /else");
  await ears.saved();
  expect(await openFaults(db)).toMatchObject([{ count: 5000, place: "GET /pay" }]);
  expect(asked).toBe(1);
});

test("a new text each time doesn't fill the table", async () => {
  for (let n = 0; n < 210; n++) await saveFault(db, { key: `k${n}`, what: `Text ${n}`, place: "" }, 1);
  expect(await db.$count(faults)).toBe(201);
  expect((await openFaults(db))[0]).toMatchObject({ what: "Many more kinds of errors", count: 10 });
});

test("when the database is gone it says so once and goes on", async () => {
  gone = true;
  console.error(failure("no"));
  await ears.saved();
  // The error, and that it couldn't be saved.
  expect(log).toHaveBeenCalledTimes(2);
  gone = false;
  console.error(failure("no"));
  await ears.saved();
  expect(await openFaults(db)).toMatchObject([{ count: 1 }]);
});

test("a new one is told once, and again when it is 100 times as many", async () => {
  const one = { key: "a", what: "TypeError: no", place: "pay in checkout.mjs:1" };
  await saveFault(db, one, 1);
  await saveFault(db, { ...one, key: "b", what: "Second" }, 2);
  await expect(tellFaults(db, () => Promise.reject(new Error("no chat")))).rejects.toThrow("no chat");
  await tellFaults(db, tell);
  await saveFault(db, one, 98);
  await tellFaults(db, tell);
  expect(told).toHaveLength(1);
  expect(told[0]).toMatch(/^Errors in the app:\n.*\n.*\nWhat they say is in the log/);
  expect(told[0]).toMatch(/TypeError, at pay in checkout.mjs:1. 1 × since 20/);
  await saveFault(db, one, 1);
  await Promise.all([tellFaults(db, tell), tellFaults(db, tell)]);
  expect(told).toHaveLength(2);
  expect(told[1]).toContain("100 ×");
});

test("what is quiet for two weeks is forgotten, and new when it comes back", async () => {
  const one = { key: "a", what: "TypeError: no", place: "" };
  await saveFault(db, one, 1);
  await tellFaults(db, tell);
  await db.update(faults).set({ lastAt: sql`now() - interval '15 days'` });
  await forget(db, { oldFaults });
  await saveFault(db, one, 1);
  await tellFaults(db, tell);
  expect(told).toHaveLength(2);
});
