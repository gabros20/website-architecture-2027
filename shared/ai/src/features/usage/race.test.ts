// Many calls at the same moment. The database inside the tests does one thing at a time and can't show this, so it needs
// a real, empty Postgres: RACE_URL=postgres://… bun test usage/race. `bun run images` does that before a release.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import { user } from "../account/tables.server.ts";
import { hold, settle } from "./store.server.ts";
import { holds, usage, windows } from "./tables.server.ts";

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

race(
  "an account that is deleted while its calls are paid for loses no cost, and nobody waits for the other",
  async () => {
    for (let round = 0; round < 25; round++) {
      const id = crypto.randomUUID();
      await db.insert(user).values({ id, name: "Zoe", email: `${id}@example.com` });
      const limits = ["week", "5h"].map((kind) => ({ key: `${kind}:${id}`, most: 1e9, hours: 5 }));
      await hold(db, id, limits, 1);
      const row = { model: id, fresh: 1, cached: 0, written: 0, output: 1, reported: false };
      let begun = 0;
      const calls = many(6, async () => {
        for (;;) {
          const got = await hold(db, id, limits, 5).catch((error: { cause?: { code?: string } }) => error.cause?.code);
          // Nobody is there any more, so nothing is asked and nothing is paid.
          if (got === "23503") return;
          if (typeof got !== "object" || !got.ok) throw new Error(JSON.stringify(got) ?? "no answer");
          begun++;
          // A call takes a while. Without a gap between them the deleting would never get its turn.
          await Bun.sleep(10 + Math.random() * 20);
          await db.transaction((tx) => settle(tx, got.id, 3, [{ ...row, userId: id, cost: 3 }]));
        }
      });
      await Bun.sleep(20 + round * 3);
      await Promise.all([db.delete(user).where(eq(user.id, id)), calls]);
      const paid = await db.select().from(usage).where(eq(usage.model, id));
      expect(paid).toHaveLength(begun);
      expect(paid.every(({ userId }) => userId === null)).toBe(true);
      expect(await db.$count(windows, eq(windows.userId, id))).toBe(0);
      // Only the one from the beginning, which nobody settled.
      expect(await db.$count(holds, isNull(holds.userId))).toBe(round + 1);
    }
  },
);
