// src/features/runs/zz-hidden.test.ts
import { beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { onlyPeople } from "../account/people.ts";
import { ask } from "../chat/store.server.ts";
import { runs } from "../chat/tables.server.ts";
import { claim, toDo } from "./store.server.ts";

let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await onlyPeople(db, "ada", "bob", "cyn");
});
let minute = 0;
async function start(userId: string) {
  const id = crypto.randomUUID();
  const got = await ask(db, userId, { id, threadId: crypto.randomUUID(), text: "Hi", model: "m", instructions: "x" });
  if (typeof got === "string") throw new Error(got);
  minute++;
  await db.update(runs).set({ createdAt: sql`now() - interval '1 day' + ${minute} * interval '1 minute'` }).where(eq(runs.id, id));
  return id;
}

test("everybody gets a turn before anybody gets a second one", async () => {
  const a = [await start("ada"), await start("ada"), await start("ada"), await start("ada")];
  const b = [await start("bob"), await start("bob")];
  const c = await start("cyn");
  expect(new Set(await toDo(db, 3))).toEqual(new Set([a[0]!, b[0]!, c]));
  expect(new Set(await toDo(db, 5))).toEqual(new Set([a[0]!, b[0]!, c, a[1]!, b[1]!]));
  expect(await toDo(db, 50)).toHaveLength(7);
});
test("one person alone gets all places, the oldest first", async () => {
  const a = [await start("ada"), await start("ada"), await start("ada")];
  expect(await toDo(db, 2)).toEqual([a[0]!, a[1]!]);
});
test("what a server works on is left out, and what it left behind comes back", async () => {
  const a = await start("ada");
  const b = await start("bob");
  await claim(db, a);
  expect(await toDo(db)).toEqual([b]);
  await db.update(runs).set({ until: sql`now() - interval '1 second'` }).where(eq(runs.id, a));
  expect(new Set(await toDo(db))).toEqual(new Set([a, b]));
});
test("five places without a number", async () => {
  for (let i = 0; i < 7; i++) await start("ada");
  expect(await toDo(db)).toHaveLength(5);
});
