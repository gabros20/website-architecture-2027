// These run on a real Postgres in memory, with the real migrations.
import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../../server/schema.ts";
import { MOST_AT_ONCE } from "./reservation.ts";
import { cancel, reservationsOf, reserve, takenDays } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values(["ada", "bo", "cy"].map((id) => ({ id, name: id, email: `${id}@example.com` })));
});

test("only one of ten people who click at the same time gets the tool", async () => {
  const tries = Array.from({ length: 10 }, (_, i) =>
    reserve(db, i % 2 ? "ada" : "bo", { toolId: "cylinder-press", from: "2027-03-01", days: 2 }),
  );
  expect((await Promise.all(tries)).filter(Boolean)).toHaveLength(1);
});

test("a loan that overlaps by one day is refused and leaves nothing behind", async () => {
  await reserve(db, "ada", { toolId: "guillotine", from: "2027-03-10", days: 3 });
  expect(await reserve(db, "bo", { toolId: "guillotine", from: "2027-03-08", days: 3 })).toBeNull();
  expect(await takenDays(db, "guillotine", "2027-03-01")).toEqual(["2027-03-10", "2027-03-11", "2027-03-12"]);
  expect(await reserve(db, "bo", { toolId: "guillotine", from: "2027-03-13", days: 1 })).not.toBeNull();
});

test("nobody can cancel for somebody else, and a cancelled day is free again", async () => {
  const wanted = { toolId: "book-press", from: "2027-04-01", days: 1 };
  const made = await reserve(db, "ada", wanted);
  expect(await cancel(db, "bo", made!.id)).toBe(false);
  expect(await cancel(db, "ada", made!.id)).toBe(true);
  expect(await reserve(db, "bo", wanted)).not.toBeNull();
  expect((await reservationsOf(db, "bo", "2027-04-01")).map((r) => r.tool)).toEqual(["Book press"]);
});

test("a loan stays on the list until its last day is over", async () => {
  await reserve(db, "ada", { toolId: "screen-table", from: "2027-05-10", days: 3 });
  const listed = async (day: string) => (await reservationsOf(db, "ada", day)).some((r) => r.from === "2027-05-10");
  expect(await listed("2027-05-12")).toBe(true);
  expect(await listed("2027-05-13")).toBe(false);
});

test("one person can't book everything, not even with many clicks at once", async () => {
  const tries = Array.from({ length: MOST_AT_ONCE + 5 }, (_, i) =>
    reserve(db, "cy", { toolId: "duplicator", from: `2027-06-${String(i + 1).padStart(2, "0")}`, days: 1 }),
  );
  const done = await Promise.allSettled(tries);
  expect(done.filter((one) => one.status === "fulfilled" && one.value)).toHaveLength(MOST_AT_ONCE);
  expect(done.filter((one) => one.status === "rejected").map((one) => String(one.reason))).toEqual(
    Array<string>(5).fill("Error: tooManyBookings"),
  );
  expect(await takenDays(db, "duplicator", "2027-06-01")).toHaveLength(MOST_AT_ONCE);
  // Somebody else still can.
  expect(await reserve(db, "bo", { toolId: "duplicator", from: "2027-06-20", days: 1 })).not.toBeNull();
});
