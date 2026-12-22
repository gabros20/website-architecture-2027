// These run on a real Postgres in memory, with the real migrations.
import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../../server/schema.ts";
import { cancel, reservationsOf, reserve, takenDays } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values(["ada", "bo"].map((id) => ({ id, name: id, email: `${id}@example.com` })));
});

test("only one of ten people who click at the same time gets the tool", async () => {
  const tries = Array.from({ length: 10 }, (_, i) =>
    reserve(db, i % 2 ? "ada" : "bo", { toolId: "track-saw", from: "2027-03-01", days: 2 }),
  );
  expect((await Promise.all(tries)).filter(Boolean)).toHaveLength(1);
});

test("a loan that overlaps by one day is refused and leaves nothing behind", async () => {
  await reserve(db, "ada", { toolId: "tile-cutter", from: "2027-03-10", days: 3 });
  expect(await reserve(db, "bo", { toolId: "tile-cutter", from: "2027-03-08", days: 3 })).toBeNull();
  expect(await takenDays(db, "tile-cutter", "2027-03-01")).toEqual(["2027-03-10", "2027-03-11", "2027-03-12"]);
  expect(await reserve(db, "bo", { toolId: "tile-cutter", from: "2027-03-13", days: 1 })).not.toBeNull();
});

test("nobody can cancel for somebody else, and a cancelled day is free again", async () => {
  const wanted = { toolId: "laser-level", from: "2027-04-01", days: 1 };
  const made = await reserve(db, "ada", wanted);
  expect(await cancel(db, "bo", made!.id)).toBe(false);
  expect(await cancel(db, "ada", made!.id)).toBe(true);
  expect(await reserve(db, "bo", wanted)).not.toBeNull();
  expect((await reservationsOf(db, "bo", "2027-04-01")).map((r) => r.tool)).toEqual(["Laser level"]);
});
