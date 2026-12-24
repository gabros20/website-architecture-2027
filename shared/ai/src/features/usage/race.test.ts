// Many calls at the same moment. The database inside the tests does one thing at a time and can't show this, so it needs
// a real, empty Postgres: RACE_URL=postgres://… bun test usage/race. `bun run images` does that before a release.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import { user } from "../account/tables.server.ts";
import { hold, settle } from "./store.server.ts";
import { windows } from "./tables.server.ts";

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
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" }).onConflictDoNothing();
});
afterAll(() => client?.end());

const many = <T>(count: number, work: () => Promise<T>) => Promise.all(Array.from({ length: count }, work));
const read = async (key: string) => (await db.select().from(windows).where(eq(windows.key, key)))[0]!;

race("50 at once against a limit of 10 let exactly 10 through", async () => {
  for (let round = 0; round < 10; round++) {
    const limit = { key: `short:${crypto.randomUUID()}`, most: 10, hours: 5 };
    // The second half of the rounds starts with a window that has just ended.
    if (round > 4)
      await db
        .insert(windows)
        .values({ key: limit.key, userId: "ada", used: 9, startedAt: new Date(0), endsAt: new Date(1) });
    const got = await many(50, () => hold(db, "ada", [limit], 1));
    expect(got.filter((g) => g.ok)).toHaveLength(10);
    expect((await read(limit.key)).held).toBe(10);
  }
});

race("holding and settling at once never lock each other, and the sum is exact", async () => {
  const limits = ["week", "5h", "answer"].map((kind) => ({
    key: `${kind}:${crypto.randomUUID()}`,
    most: 1e9,
    hours: 5,
  }));
  await many(40, async () => {
    for (let i = 0; i < 10; i++) {
      const got = await hold(db, "ada", i % 2 ? limits : limits.toReversed(), 5);
      if (got.ok) await many(2, () => db.transaction((tx) => settle(tx, got.id, 3)));
    }
  });
  for (const { key } of limits) expect(await read(key)).toMatchObject({ used: 1200, held: 0 });
});
