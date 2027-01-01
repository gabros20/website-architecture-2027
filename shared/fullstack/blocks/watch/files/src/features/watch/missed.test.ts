import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { betterAuth } from "better-auth";
import { sql } from "drizzle-orm";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { countMissed } from "./missed.server.ts";
import { missed } from "./tables.server.ts";
import { missedSignIns } from "./watches.server.ts";

const site = "https://site.example";
const ada = { name: "Ada Kern", email: "ada@example.com", password: "correct horse battery" };

let db: Db;
beforeAll(async () => {
  process.env.SITE_URL = site;
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(missed);
});

const start = () => {
  const auth = betterAuth({
    ...authOptions(db, {}),
    plugins: [countMissed(db)],
    rateLimit: { enabled: false },
    logger: { disabled: true },
  });
  return async (path: string, body: object) => {
    const headers = { "content-type": "application/json", origin: site };
    const request = new Request(`${site}/api/auth/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    return (await auth.handler(request)).status;
  };
};

test("a wrong password counts, for an address with an account and for one without, and a right one doesn't", async () => {
  const call = start();
  await call("sign-up/email", ada);
  expect(await call("sign-in/email", { ...ada, password: "something else" })).toBe(401);
  expect(await call("sign-in/email", { ...ada, email: "nobody@example.com" })).toBe(401);
  expect(await call("sign-in/email", ada)).toBe(200);
  // No password was tried here.
  expect(await call("sign-in/email", { email: "no address", password: "x" })).toBe(400);
  const rows = await db.select().from(missed);
  expect(rows.map(({ count }) => count)).toEqual([2]);
  // Nothing in it says who it was.
  expect(Object.keys(rows[0]!)).toEqual(["hour", "count"]);
});

test("nobody waits longer or is turned away because the number can't be written", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const call = start();
  await db.execute(sql`alter table missed_sign_ins rename to gone`);
  expect(await call("sign-in/email", { ...ada, password: "something else" })).toBe(401);
  await db.execute(sql`alter table gone rename to missed_sign_ins`);
  expect(quiet).toHaveBeenCalled();
  quiet.mockRestore();
});

const hour = (ago: number) => sql`date_trunc('hour', now()) - ${`${ago} hours`}::interval`;
test("a few typing mistakes are nothing, a hundred in an hour are, and two hours later it is over", async () => {
  expect(await missedSignIns.ask(db)).toBe(0);
  await db.insert(missed).values({ hour: hour(0), count: 40 });
  await db.insert(missed).values({ hour: hour(2), count: 5000 });
  expect(await missedSignIns.ask(db)).toBe(0);
  await db.insert(missed).values({ hour: hour(1), count: 300 });
  expect(await missedSignIns.ask(db)).toBe(300);
});
