// A migration while the site is busy. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test server/race. Run it after a change in scripts/migrate.ts.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { bringUp } from "../../scripts/migrate.ts";

const url = process.env.RACE_URL;
let folder: string;
const first = "create table busy (id int)";
const second = "create table second (id int);--> statement-breakpoint\nalter table busy add column more int";
const third = "select pg_sleep(1);--> statement-breakpoint\ncreate table third (id int)";
/** A folder of migrations as Drizzle writes it. */
const migrations = (...all: string[]) => {
  const entries = all.map((_, idx) => ({ idx, when: idx + 1, tag: `000${idx}_x`, breakpoints: true }));
  return Promise.all([
    ...all.map((text, i) => Bun.write(join(folder, `000${i}_x.sql`), text)),
    Bun.write(join(folder, "meta/_journal.json"), JSON.stringify({ entries })),
  ]);
};

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "migrations-"));
});
afterAll(() => rm(folder, { recursive: true }));

test.skipIf(!url)("a slow query doesn't make a migration hold up everybody else", async () => {
  const client = postgres(url!, { max: 10, onnotice: () => {} });
  const slow = postgres(url!, { max: 1, onnotice: () => {} });
  const has = async (table: string) =>
    (await client<{ yes: boolean }[]>`select to_regclass(${table}) is not null as yes`)[0]!.yes;
  await migrations(first);
  await bringUp(url!, folder);
  await migrations(first, second);

  // Somebody reads for a long time. The migration can't have the table, and whoever comes after it only reads.
  await slow`begin`;
  await slow`select * from busy`;
  const wait = { patience: 300, tries: 3, pause: 100 };
  const failed = bringUp(url!, folder, wait).catch((error: Error) => error.message);
  let longest = 0;
  for (let i = 0; i < 12; i++) {
    const began = performance.now();
    await client`select * from busy`;
    longest = Math.max(longest, performance.now() - began);
    await Bun.sleep(50);
  }
  expect(longest).toBeLessThan(600);
  expect(await failed).toContain("busy");
  // All or nothing: the table that it could make isn't there either.
  expect(await has("second")).toBe(false);

  // It ends while the migration still tries.
  const again = bringUp(url!, folder, { ...wait, tries: 20 });
  await Bun.sleep(500);
  await slow`commit`;
  await again;
  expect(await has("second")).toBe(true);
  await Promise.all([slow.end(), client.end()]);
});

test.skipIf(!url)("two deployments at once: the second waits for the first, however long it takes", async () => {
  await migrations(first, second, third);
  await Promise.all([1, 2].map(() => bringUp(url!, folder, { patience: 100, tries: 1, pause: 0 })));
});
