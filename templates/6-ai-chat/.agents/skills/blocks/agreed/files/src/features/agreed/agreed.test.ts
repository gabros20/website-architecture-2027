import { beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { agree, agreedBy, agrees, takeBack } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
const yes = async (owner: string, what: string) =>
  (await db.select({ yes: agrees(db, sql`'user:' || ${owner}::text`, what) }).from(sql`(select 1) one`))[0]!.yes;

test("the first words count until somebody takes it back, and nothing is covered up", async () => {
  await agree(db, "user:ada", "newsletter", "Send me the news.");
  await agree(db, "user:ada", "newsletter", "Küldjétek a híreket.");
  expect([await yes("ada", "newsletter"), await yes("ben", "newsletter"), await yes("ada", "terms:2027-01")]).toEqual([
    true,
    false,
    false,
  ]);
  expect(await agreedBy(db, "user:ada")).toMatchObject([{ words: "Send me the news.", takenBack: null }]);
  expect([await takeBack(db, "user:ada", "newsletter"), await takeBack(db, "user:ada", "newsletter")]).toEqual([
    true,
    false,
  ]);
  expect(await yes("ada", "newsletter")).toBe(false);
  await agree(db, "user:ada", "newsletter", "Send me the letter.");
  expect(await yes("ada", "newsletter")).toBe(true);
  const all = await agreedBy(db, "user:ada");
  expect(all.map(({ words, takenBack }) => [words, takenBack !== null])).toEqual([
    ["Send me the letter.", false],
    ["Send me the news.", true],
  ]);
});
