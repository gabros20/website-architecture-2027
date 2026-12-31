import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import type { ModelMessage } from "ai";
import { eq, sql } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { usage, windows } from "../usage/tables.server.ts";
import type { Model } from "./model.ts";
import { isFull, lookBack, startFromNotes, tidy, writeNotes } from "./notes.server.ts";
import { readSent, renew, shown } from "./sent.server.ts";
import { readEntries } from "./store.server.ts";
import { entries, notes, runs, threads } from "./tables.server.ts";

let db: Db;
let seen: LanguageModelV4CallOptions[] = [];
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  seen = [];
  await db.delete(user);
  await db.delete(usage);
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

const price = { input: 2, cached: 0.1, written: 2.5, output: 10 };
function model(...lines: Line[]): Model {
  const next = (request: LanguageModelV4CallOptions) => {
    seen.push(request);
    return lines[seen.length - 1] ?? { say: "Nothing more." };
  };
  return { id: "scripted", name: "Script", model: scripted(next), price, output: 100, window: 3_000 };
}
const runId = crypto.randomUUID();
const limits = [{ key: "5h:ada", most: DOLLAR, hours: 5 }];
const find = { about: "Finds a thing", input: z.object({ what: z.string() }) };

async function begin(...messages: ModelMessage[]) {
  const id = crypto.randomUUID();
  const words = { title: "Ink", model: "scripted", instructions: "Be brief." };
  await db.insert(threads).values({ id, userId: "ada", ...words });
  await add(id, ...messages);
  return id;
}
async function add(id: string, ...messages: ModelMessage[]) {
  if (!messages.length) return;
  const first = await lengthOf(id);
  await db.insert(entries).values(messages.map((message, i) => ({ threadId: id, seq: first + i, message })));
  await db
    .update(threads)
    .set({ length: first + messages.length })
    .where(eq(threads.id, id));
}
const lengthOf = async (id: string) => (await db.select().from(threads).where(eq(threads.id, id)))[0]!.length;
/** A new question, as an answer begins: the last entry is the question. */
async function question(id: string, text: string, tools = { find }, name = "scripted") {
  await add(id, ask(text));
  const seq = (await lengthOf(id)) - 1;
  await db.insert(runs).values({ id: crypto.randomUUID(), threadId: id, userId: "ada", seq, status: "done" });
  const now = await shown(tools);
  await db.transaction((tx) => renew(tx, { threadId: id, seq }, name, now));
}
const ask = (text: string): ModelMessage => ({ role: "user", content: text });
const say = (text: string): ModelMessage => ({
  role: "assistant",
  content: [
    { type: "reasoning", text: "Hm.", providerOptions: { anthropic: { signature: "signed" } } },
    { type: "text", text, providerOptions: { openai: { itemId: "msg_1" } } },
  ],
});
const use = (id: string, result: string): ModelMessage[] => [
  { role: "assistant", content: [{ type: "tool-call", toolCallId: id, toolName: "find", input: { what: "ink" } }] },
  {
    role: "tool",
    content: [{ type: "tool-result", toolCallId: id, toolName: "find", output: { type: "text", value: result } }],
  },
];
const sentOf = async (id: string) => JSON.stringify((await readSent(db, id)).request);
const work = (threadId: string, m: Model) => ({ threadId, userId: "ada", about: runId, model: m, limits });
const long = "The ink dries slowly on this paper. ".repeat(150);
const written = async (id: string, m: Model) => writeNotes(db, await readSent(db, id), work(id, m));

test("an unchanged conversation keeps its thinking, and every request begins with the one before", async () => {
  const id = await begin();
  await question(id, "Which ink?");
  const one = (await readSent(db, id)).request;
  await add(id, say("Blue."));
  await question(id, "And paper?");
  const two = (await readSent(db, id)).request;
  expect(JSON.stringify(two.messages.slice(0, 1))).toBe(JSON.stringify(one.messages));
  expect(JSON.stringify(two.tools)).toBe(JSON.stringify(one.tools));
  expect(JSON.stringify(two.messages)).toContain("signed");
});

test("after a change of a tool or the model, thinking from before stays out, and new thinking stays in", async () => {
  for (const change of [() => ({ find: { ...find, about: "Finds things" } }), () => "other"]) {
    const id = await begin();
    await question(id, "Which ink?");
    await add(id, say("Blue."));
    const now = change();
    await question(
      id,
      "And paper?",
      ...((typeof now === "string" ? [{ find }, now] : [now]) as [{ find: typeof find }]),
    );
    const sent = await sentOf(id);
    expect(sent).toContain("Blue.");
    for (const gone of ["signed", "Hm.", "msg_1"]) expect(sent).not.toContain(gone);
    await add(id, say("Thick."));
    expect(await sentOf(id)).toContain("signed");
    // The conversation itself never changes.
    expect(JSON.stringify(await readEntries(db, id))).toContain("signed");
  }
});

test("a tool that changes in the middle of an answer is still sent as it was", async () => {
  const id = await begin();
  await question(id, "Which ink?");
  const before = await sentOf(id);
  await shown({ find: { ...find, about: "Finds things" } });
  expect(await sentOf(id)).toBe(before);
});

test("notes take the place of the beginning, exact values survive, and the last round stays", async () => {
  const id = await begin();
  await question(id, `The invoice is INV-2093-B. ${long}`);
  await add(id, say("Noted: 1,249.50 €."));
  await question(id, "Thanks");
  await add(id, say("You are welcome."));
  const m = model({ say: "Ada asked about an invoice." });
  await tidy(db, work(id, m));

  // The request for the notes is the usual one with a question more, so the provider has its beginning ready.
  const usual = await readSent(db, id);
  expect(seen[0]!.prompt.length).toBe(usual.request.messages.length + 2);
  expect(seen[0]!.toolChoice).toEqual({ type: "none" });
  expect(seen[0]!.tools).toHaveLength(1);
  const [paid] = await db.select().from(usage);
  expect(paid).toMatchObject({ about: runId, userId: "ada" });
  expect((await db.select().from(windows)).map((w) => w.held)).toEqual([0]);

  await question(id, "What was the invoice?");
  const { request, size } = await readSent(db, id);
  const text = JSON.stringify(request.messages);
  expect(size).toBeLessThan(usual.size / 3);
  expect(request.messages.map((message) => message.role)).toEqual([
    "user",
    "assistant",
    "tool",
    "assistant",
    "user",
    "assistant",
    "user",
  ]);
  for (const kept of ["Ada asked about an invoice.", "INV-2093-B", "1,249.50 €", "Thanks", "You are welcome."])
    expect(text).toContain(kept);
  for (const gone of ["dries slowly on this paper. The ink dries", "signed"]) expect(text).not.toContain(gone);
  expect((await readEntries(db, id)).length).toBe(5);
});

test("new notes come after the old ones, word for word", async () => {
  const id = await begin();
  const m = model({ say: "First notes." }, { say: "Second notes." });
  for (const [text, answer] of [
    [`Room A-17. ${long}`, "Yes."],
    [`Room B-42. ${long}`, "No."],
  ] as const) {
    await question(id, text);
    await add(id, say(answer));
    await tidy(db, work(id, m));
  }
  expect(seen).toHaveLength(2);
  const all = await db.select().from(notes).where(eq(notes.threadId, id)).orderBy(notes.seq);
  expect(all[1]!.text.startsWith(all[0]!.text)).toBe(true);
  expect(all[1]!.text).toContain("Second notes.");
  for (const room of ["A-17", "B-42"]) expect(all[1]!.text.split(room)).toHaveLength(2);
});

test("in the middle of an answer its question and the last results stay as they are", async () => {
  const id = await begin(ask(long + long), say("Yes."));
  await question(id, "Find order 77-X for me");
  await add(id, ...use("1", "Little"), ...use("2", "Nothing"));
  const sent = await readSent(db, id);
  const m = model({ say: "Two searches done." });
  expect(isFull(sent, m)).toBe(true);
  expect(await writeNotes(db, sent, work(id, m))).toEqual({ ok: true, cut: 2 });
  await startFromNotes(db, id, 2);
  const after = await readSent(db, id);
  expect(isFull(after, m)).toBe(false);
  const { messages } = after.request;
  expect(messages.map((message) => message.role).join(" ")).toBe(
    "user assistant tool user assistant tool assistant tool",
  );
  expect(JSON.stringify(messages).split("Find order 77-X for me")).toHaveLength(2);
  // The next server that looks finds the notes and pays nothing.
  expect(await writeNotes(db, sent, work(id, m))).toEqual({ ok: true, cut: 2 });
  expect(seen).toHaveLength(1);
  // The next question keeps them.
  await add(id, say("Here it is."));
  await question(id, "Thanks");
  expect(await sentOf(id)).toContain("Two searches done.");
});

test("a task of many steps never loses its own words, however often the notes are written", async () => {
  const id = await begin();
  await question(id, "Find order 77-X for me and stop at the first match");
  const m = model(...Array.from({ length: 9 }, (_, i) => ({ say: `Part ${i}. ${"Searched a drawer. ".repeat(15)}` })));
  for (let step = 0; step < 60; step++) {
    await add(id, ...use(String(step), "Drawer with paper and ink. ".repeat(15)));
    const sent = await readSent(db, id);
    if (!isFull(sent, m)) continue;
    const made = await writeNotes(db, sent, work(id, m));
    await startFromNotes(db, id, made!.ok ? made!.cut : 0);
    const now = await sentOf(id);
    expect(now.split("77-X for me and stop at the first match")).toHaveLength(2);
    expect(now).toContain(`"toolCallId":"${step}"`);
  }
  // Often enough that they were written anew, and not at every step.
  expect(seen.length).toBeGreaterThan(3);
  expect(seen.length).toBeLessThan(12);
});

test("notes come before the price of every word goes up, and not when they would cover next to nothing", async () => {
  const id = await begin(ask(long), say("Yes."), ask("And now?"));
  const sent = await readSent(db, id);
  const [small, dear] = [model(), model()];
  small.window = dear.window = 6_000;
  dear.price = { ...price, long: { ...price, over: 1_500 } };
  expect([isFull(sent, small), isFull(sent, dear)]).toEqual([false, true]);
  const tools = { ...sent, size: 5_000, entries: sent.entries.slice(1) };
  expect(isFull(tools, small)).toBe(false);
  expect(isFull({ ...tools, size: 6_000 }, small)).toBe(true);
});

test("nothing to shorten, no money or no model: the conversation stays as it is", async () => {
  const id = await begin();
  await question(id, "Hello");
  expect(await written(id, model())).toBeUndefined();
  await add(id, say(long));
  const poor = { ...work(id, model({ say: "Notes" })), limits: [{ key: "5h:ada", most: 1, hours: 5 }] };
  expect(await writeNotes(db, await readSent(db, id), poor)).toMatchObject({ ok: false, why: "limit" });
  const log = spyOn(console, "error").mockImplementation(() => {});
  expect(await written(id, model(...Array.from({ length: 9 }, (): Line => ({ down: true }))))).toEqual({
    ok: false,
    why: "modelDown",
    shorter: false,
  });
  seen = [];
  expect(await written(id, model({ say: "Half of the", breaks: true }))).toEqual({
    ok: false,
    why: "modelDown",
    shorter: false,
  });
  log.mockRestore();
  expect(await db.select().from(notes)).toEqual([]);
});

test("looks back into what the notes left out, and only into this conversation", async () => {
  await begin(ask("The secret of somebody else is swordfish"));
  const id = await begin(ask("The box is green"), ...use("1", "Order 77-X was sent on Monday"), say("Sent."));
  const look = (words?: string) => lookBack.run({ words }, { db, threadId: id });
  expect(await look()).toContain("Nothing was left out");
  expect(await look("77-x sent")).toMatchObject([
    { who: "tool", text: "Order 77-X was sent on Monday" },
    { who: "assistant", text: "Sent." },
  ]);
  expect(await look("swordfish")).toContain("Nothing in this conversation");
  await db.insert(notes).values({ threadId: id, seq: 1, text: "A green box." });
  expect(await look()).toBe("A green box.");
  await db.execute(sql`delete from ${threads}`);
  expect(await db.select().from(notes)).toEqual([]);
});
