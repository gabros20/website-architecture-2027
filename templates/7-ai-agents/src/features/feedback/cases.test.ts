import { beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import type { Model } from "../chat/model.ts";
import { ask } from "../chat/store.server.ts";
import { entries, runs, threads } from "../chat/tables.server.ts";
import { heldBack, readCases, tryCase } from "./cases.server.ts";
import { rate } from "./store.server.ts";

let db: Db;
const threadId = crypto.randomUUID();
beforeEach(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

/** A question with its answer. */
async function talk(text: string, answer: string) {
  const id = crypto.randomUUID();
  await ask(db, "ada", { id, threadId, text, model: "m", instructions: "Old instructions" });
  const [thread] = await db
    .update(threads)
    .set({ length: sql`${threads.length} + 1` })
    .returning();
  const message = { role: "assistant" as const, content: answer };
  await db.insert(entries).values({ threadId, seq: thread!.length - 1, message });
  await db.update(runs).set({ status: "done" }).where(eq(runs.id, id));
  return id;
}

const one = {
  id: "1",
  model: "m",
  messages: [{ role: "user" as const, content: "How much ink?" }],
  tools: [],
  answer: "OLD",
  reason: "Wrong number",
  better: "Six.",
};
const model = (judge: (asked: string) => Line): Model => ({
  id: "m",
  name: "M",
  model: scripted((request) => {
    const text = JSON.stringify(request.prompt);
    return text.includes("You compare two answers") ? judge(text) : { say: "NEW" };
  }),
  price: { input: 1, cached: 1, written: 1, output: 1 },
  output: 100,
  window: 10_000,
});

test("a corrected answer becomes a case, with what the model had read and nothing after it", async () => {
  const good = await talk("First", "One");
  const wrong = await talk("Second", "Two");
  await talk("Third", "Three");
  await rate(db, "ada", good, { good: true });
  await rate(db, "ada", wrong, { good: false });
  expect(await readCases(db)).toEqual([]);
  await rate(db, "ada", wrong, { good: false, reason: "No", better: "2" });
  const [found, ...more] = await readCases(db);
  expect(more).toEqual([]);
  expect(found).toMatchObject({ id: wrong, model: "m", answer: "Two", reason: "No", better: "2" });
  const read = JSON.stringify(found!.messages);
  expect(read).toContain("First");
  expect(read).toContain("Second");
  expect(read).not.toMatch(/Two|Third/);
});

const prefers = (word: string) => model((asked) => ({ say: new RegExp(`<a>\\\\n${word}`).test(asked) ? "A" : "B" }));
const says = (say: string) => model(() => ({ say }));

test("only an answer that wins from both places is better", async () => {
  expect(await tryCase(prefers("NEW"), "x", one)).toMatchObject({ verdict: "better", now: "NEW" });
  expect(await tryCase(prefers("OLD"), "x", one)).toMatchObject({ verdict: "worse" });
  for (const say of ["A", "B", "SAME", "No idea"])
    expect(await tryCase(says(say), "x", one)).toMatchObject({ verdict: "same" });
});

test("a model that is down or a conversation that is too long counts as failed", async () => {
  expect(
    await tryCase(
      model(() => ({ down: true })),
      "x",
      one,
    ),
  ).toMatchObject({ verdict: "failed" });
  const long = { ...one, messages: [{ role: "user" as const, content: "ink ".repeat(20_000) }] };
  expect(
    await tryCase(
      model(() => ({ say: "B" })),
      "x",
      long,
    ),
  ).toMatchObject({ verdict: "failed", cost: 0 });
});

test("one case in four is held back", () => {
  expect(Array.from({ length: 8 }, (_, i) => heldBack(i)).filter(Boolean)).toHaveLength(2);
});
