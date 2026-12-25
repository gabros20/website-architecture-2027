// src/features/runs/zz-hidden.test.ts
import { beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { onlyPeople } from "../account/people.ts";
import type { Model } from "../chat/model.ts";
import { ask, readEntries } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { tool } from "../chat/tool.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { readOperations, say } from "./store.server.ts";
import { work } from "./work.server.ts";

let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await onlyPeople(db, "ada");
});
const DIRTY = "a\0b\ud83d c \u{1f600}";
const CLEAN = "ab\ufffd c \u{1f600}";
const model = (...lines: Line[]): Model => {
  let next = 0;
  return { id: "m", name: "M", model: scripted(() => lines[next++] ?? { say: "Nothing more." }), price: { input: 1, cached: 1, written: 1, output: 1 }, output: 100, window: 100_000 };
};
async function begin(text: string) {
  const [id, threadId] = [crypto.randomUUID(), crypto.randomUUID()];
  const got = await ask(db, "ada", { id, threadId, text, model: "m", instructions: "x" });
  if (typeof got === "string") throw new Error(got);
  return { id, threadId };
}
const go = (id: string, m: Model, run: () => Promise<unknown> = () => Promise.resolve(DIRTY)) =>
  work(db, id, () => ({ model: m, limits: [{ key: "x", most: DOLLAR }], tools: { read: tool({ about: "Reads", risk: "read", input: z.object({ what: z.optional(z.string()) }), run }) } }));
const all = async (threadId: string) => JSON.stringify((await readEntries(db, threadId)).map((entry) => entry.message));

test("the result of a tool", async () => {
  const { id } = await begin("Hi");
  expect(await go(id, model({ use: [{ name: "read", input: {} }] }, { say: "Fine." }))).toBe("done");
  expect((await readOperations(db, [id]))[0]!.result).toBe(CLEAN);
});
test("what a tool says when it can't", async () => {
  const { id } = await begin("Hi");
  expect(await go(id, model({ use: [{ name: "read", input: {} }] }, { say: "Fine." }), () => Promise.reject(new Refused(DIRTY)))).toBe("done");
  expect((await readOperations(db, [id]))[0]!.result).toBe(CLEAN);
});
test("the question, and the title made of it", async () => {
  const { id, threadId } = await begin(DIRTY);
  expect(await go(id, model({ say: "Fine." }))).toBe("done");
  expect(await all(threadId)).toContain(CLEAN);
  expect((await db.select().from(threads).where(eq(threads.id, threadId)))[0]!.title).toBe(CLEAN);
});
test("words that a person adds while it works", async () => {
  const { id, threadId } = await begin("Hi");
  await say(db, "ada", id, DIRTY);
  expect(await go(id, model({ say: "Fine." }, { say: "Heard." }))).toBe("done");
  expect(await all(threadId)).toContain(CLEAN);
});
test("what the model says, and what it gives a tool", async () => {
  const { id } = await begin("Hi");
  expect(await go(id, model({ use: [{ name: "read", input: { what: "x\0y\ud83d" } }] }, { say: `Fi\0ne. ${DIRTY}` }), () => Promise.resolve("ok"))).toBe("done");
  expect((await db.select().from(runs).where(eq(runs.id, id)))[0]!.status).toBe("done");
});
