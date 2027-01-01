// Many answers at the same moment that all have to be paid with credits. It needs a real, empty Postgres:
// RACE_URL=postgres://… bun test credits/race.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../../server/db.server.ts";
import * as schema from "../../../server/schema.ts";
import { give, left } from "../../access/store.server.ts";
import { user } from "../../account/tables.server.ts";
import { DOLLAR } from "../cost.ts";
import { CREDIT } from "../credit.server.ts";
import { limitsOf } from "../limits.ts";
import { holdInLine, settle } from "../store.server.ts";

const url = process.env.RACE_URL;
const race = test.skipIf(!url);
let client: postgres.Sql;
let db: Db;
beforeAll(async () => {
  if (!url) return;
  client = postgres(url, { max: 50, onnotice: () => {} });
  const real = drizzle({ client, schema });
  await migrate(real, { migrationsFolder: "drizzle" });
  db = real;
});
afterAll(() => client?.end());

race("twenty answers at once take one credit each, and the ones without a credit don't start", async () => {
  for (const many of [30, 12]) {
    const id = crypto.randomUUID();
    await db.insert(user).values({ id, name: "Ada", email: `${id}@example.com` });
    await give(db, `stripe:${id}`, `user:${id}`, { credits: { answers: many } });
    const ask = async (amount: number) => holdInLine(db, id, await limitsOf(db, id), amount, { seconds: 20 });
    const free = await ask(DOLLAR);
    if (free.ok) await db.transaction((tx) => settle(tx, free.id, DOLLAR));
    const all = await Promise.all(Array.from({ length: 20 }, () => ask(CREDIT)));
    const begun = all.filter((one) => one.ok);
    expect([many, begun.length]).toEqual([many, Math.min(20, many)]);
    expect(await left(db, `user:${id}`, "answers")).toBe(Math.max(0, many - 20));
    for (const one of begun) await db.transaction((tx) => settle(tx, one.id, 0));
  }
});
