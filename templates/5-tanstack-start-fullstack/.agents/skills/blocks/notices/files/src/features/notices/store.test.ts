import { beforeEach, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { answerBell } from "./answer.server.ts";
import { say } from "./notice.ts";
import { markRead, noticesOf, notify, unread } from "./store.server.ts";
import { notices } from "./tables.server.ts";

const answered = (question: string) => ({ kind: "answered", by: "Ben", question }) as const;
let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
});

test("a change that fails tells nobody", async () => {
  const change = db.transaction(async (tx) => {
    await notify(tx, ["ada"], answered("When?"));
    throw new Error("the rest failed");
  });
  await expect(change).rejects.toThrow("the rest failed");
  expect(await unread(db, "ada")).toBe(0);
});

test("reading covers what the person saw, and only their own", async () => {
  await notify(db, ["ada", "eve"], answered("When?"));
  await db.update(notices).set({ createdAt: sql`now() - interval '1 minute'` });
  const seen = await noticesOf(db, "ada");
  expect(seen.map((one) => one.what)).toEqual([answered("When?")]);
  await notify(db, ["ada"], answered("Where?"));
  await markRead(db, "eve", seen[0]!.id);
  expect(await unread(db, "eve")).toBe(1);
  await markRead(db, "ada", seen[0]!.id);
  expect(await unread(db, "ada")).toBe(1);
  expect((await noticesOf(db, "ada")).map((one) => one.readAt === null)).toEqual([true, false]);
});

test("the bell stops counting at 100", async () => {
  await notify(
    db,
    Array.from({ length: 130 }, () => "ada"),
    answered("Again?"),
  );
  expect(await unread(db, "ada")).toBe(100);
  await notify(db, [], answered("Nobody?"));
});

test("a sentence gets its names, also one with braces of its own", () => {
  const what = { kind: "answered", by: "Ben", question: "{by}?" } as const;
  expect(say("{by} answered: {question} {else}", what)).toBe("Ben answered: {by}? {else}");
});

test("the bell tells nobody a number who isn't signed in", async () => {
  expect((await answerBell(db, null)).status).toBe(401);
  await notify(db, ["ada"], answered("When?"));
  expect(await (await answerBell(db, { id: "ada" })).json()).toEqual({ unread: 1 });
  expect(await (await answerBell(db, { id: "eve" })).json()).toEqual({ unread: 0 });
});
