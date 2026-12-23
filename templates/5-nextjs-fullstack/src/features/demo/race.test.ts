import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { reservations, user } from "../../server/schema.ts";
import { runRace } from "./race.server.ts";

test("a check in the code lets many people in, the key lets in one, and nothing is left behind", async () => {
  const db = await openPglite("memory");
  const { checked, keyed } = await runRace(db, 50);
  expect(checked.won.filter(Boolean).length).toBeGreaterThan(1);
  expect(keyed.won.filter(Boolean)).toHaveLength(1);
  expect(await db.select().from(reservations)).toEqual([]);
  expect(await db.select().from(user)).toEqual([]);
});
