import { beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { ask } from "../chat/store.server.ts";
import { opinionsOf, rate } from "./store.server.ts";
import { feedback } from "./tables.server.ts";

let db: Db;
const [thread, run] = [crypto.randomUUID(), crypto.randomUUID()];
beforeEach(async () => {
  db = await openPglite("memory");
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  await ask(db, "ada", { id: run, threadId: thread, text: "Hello", model: "m", instructions: "" });
});

test("an opinion can change and be taken back", async () => {
  await rate(db, "ada", run, { good: false, reason: "Too long", better: "Hi." });
  expect(await db.select().from(feedback)).toMatchObject([{ good: false, reason: "Too long", better: "Hi." }]);
  await rate(db, "ada", run, { good: true });
  expect(await db.select().from(feedback)).toMatchObject([{ good: true, reason: null, better: null }]);
  expect(await opinionsOf(db, "ada", thread)).toEqual({ [run]: true });
  await rate(db, "ada", run);
  expect(await opinionsOf(db, "ada", thread)).toEqual({});
});

test("nobody rates the answers of somebody else", async () => {
  await expect(rate(db, "bob", run, { good: false })).rejects.toThrow("noConversation");
  await rate(db, "ada", run, { good: true });
  await expect(rate(db, "bob", run)).rejects.toThrow("noConversation");
  expect(await opinionsOf(db, "ada", thread)).toEqual({ [run]: true });
  expect(await opinionsOf(db, "bob", thread)).toEqual({});
});
