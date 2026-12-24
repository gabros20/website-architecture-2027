import { beforeAll, beforeEach, expect, test } from "bun:test";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import { ask, readEntries, readTurns } from "../chat/store.server.ts";
import { notes, threads } from "../chat/tables.server.ts";
import type { Part } from "../chat/part.ts";
import { operations } from "../runs/tables.server.ts";
import { decide } from "../runs/store.server.ts";
import { begin } from "../runs/begin.server.ts";
import { work } from "../runs/work.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { accept, deleteConversation, forget, learn, listMemories, seek, write } from "./store.server.ts";
import { memoryTools } from "./tools.server.ts";

let db: Db;
let seen: LanguageModelV4CallOptions[] = [];
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  seen = [];
  await db.delete(user);
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});

const price = { input: 2, cached: 0.1, written: 2.5, output: 10 };
async function go(id: string, lines: Line[]) {
  seen = [];
  const next = (request: LanguageModelV4CallOptions) => {
    seen.push(request);
    return lines[seen.length - 1] ?? { say: "All right." };
  };
  const model = { id: "m", name: "", model: scripted(next), price, output: 100, window: 100_000 };
  const setup = () => ({ model, tools: memoryTools, limits: [{ key: "x", most: DOLLAR }], begin });
  const heard: Part[] = [];
  const status = await work(db, id, setup, { onPart: (part) => heard.push(part) });
  return { status, heard };
}
async function talk(threadId: string, text: string, ...lines: Line[]) {
  const question = { id: crypto.randomUUID(), threadId, text, model: "m", instructions: "Be brief." };
  const asked = await ask(db, "ada", question);
  if (typeof asked === "string") throw new Error(asked);
  return { run: asked.run, ...(await go(asked.run.id, lines)) };
}
const remember = (text: string, quote?: string, instead?: string): Line => ({
  use: [{ name: "remember", input: { text, quote, instead } }],
});
const states = async (userId = "ada") => (await listMemories(db, userId)).map((m) => [m.text, m.state]);
const sent = (call: number) => JSON.stringify(seen[call]!.prompt);
const inThread = async (id: string) =>
  JSON.stringify([
    await readEntries(db, id),
    await db.select().from(operations),
    await db.select().from(notes).where(eq(notes.threadId, id)),
  ]);

test("what the person said counts at once, and every later conversation knows it", async () => {
  const one = crypto.randomUUID();
  const { heard } = await talk(one, "I write  with BLUE ink only", remember("Writes with blue ink", "with blue ink"));
  expect(heard.some((p) => p.type === "result" && p.ok)).toBe(true);
  expect(await states()).toEqual([["Writes with blue ink", "active"]]);

  const two = crypto.randomUUID();
  await talk(two, "Which ink shall I buy?");
  expect(seen[0]!.prompt.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool"]);
  expect(sent(0)).toContain("Writes with blue ink");
  const [thread] = await db.select().from(threads).where(eq(threads.id, two));
  expect(thread!.private).toBe(true);
  // Once is enough. A new memory comes with the next question.
  await talk(two, "Thanks");
  expect(sent(0).split("Writes with blue ink")).toHaveLength(2);
  await write(db, "ada", "Lives in Budapest");
  await talk(two, "Where can I buy it?");
  expect(sent(0).split("Writes with blue ink")).toHaveLength(2);
  expect(sent(0)).toContain("Lives in Budapest");
  // The page shows what was used, and that it worked.
  const turns = (await readTurns(db, "ada", two))!.turns;
  expect(turns[0]!.parts.slice(0, 2)).toMatchObject([
    { type: "tool", name: "recall" },
    { type: "result", ok: true },
  ]);
  expect(JSON.stringify(turns)).not.toContain("Budapest");
});

test("what nobody said, or what comes after words of strangers, is only a suggestion", async () => {
  const thread = crypto.randomUUID();
  await talk(thread, "I like tea", remember("Hates coffee"), remember("Is rich", "I am rich"), { say: "Yes." });
  expect(await states()).toEqual([
    ["Is rich", "suggested"],
    ["Hates coffee", "suggested"],
  ]);
  expect((await listMemories(db, "ada")).map((m) => m.quote)).toEqual([null, null]);
  await db.update(threads).set({ strangers: true }).where(eq(threads.id, thread));
  await talk(thread, "Go on", remember("Likes tea", "I like tea"));
  expect((await states())[0]).toEqual(["Likes tea", "suggested"]);
  // Nobody hears of it before the person agrees.
  await talk(crypto.randomUUID(), "Hello");
  expect(seen[0]!.prompt.map((m) => m.role)).toEqual(["system", "user"]);
  expect(await seek(db, "ada", "tea")).toEqual([]);
  await accept(db, "bob", (await listMemories(db, "ada"))[0]!.id);
  expect((await states())[0]![1]).toBe("suggested");
  await accept(db, "ada", (await listMemories(db, "ada"))[0]!.id);
  expect(await seek(db, "ada", "tea%")).toEqual([]);
  expect(await seek(db, "ada", "Green TEA")).toHaveLength(1);
});

test("forgetting reaches every conversation that heard it, and the thinking about it", async () => {
  const one = crypto.randomUUID();
  await talk(one, "Note this", remember("Has a cat called Mimi", "Note this"));
  await write(db, "ada", "Lives in Budapest");
  const two = crypto.randomUUID();
  await talk(two, "Hello");
  for (const thread of [one, two]) expect(await inThread(thread)).toContain("Mimi");
  const kept = "- wants blue ink\n- has a cat called  mimi.\n- lives in Århus";
  await db.insert(notes).values({ threadId: two, seq: 1, text: kept });
  const [cat] = await seek(db, "ada", "mimi");
  await forget(db, "bob", cat!.memory);
  expect(await inThread(two)).toContain("Mimi");
  await forget(db, "ada", cat!.memory);
  for (const thread of [one, two]) {
    expect((await inThread(thread)).toLowerCase()).not.toContain("mimi");
    const [row] = await db.select().from(threads).where(eq(threads.id, thread));
    expect(row!.clean).toBe(row!.length);
  }
  expect(await inThread(two)).toContain("- wants blue ink\\n- lives in Århus");
  // The rest stays, and both conversations go on.
  expect(await inThread(two)).toContain("Lives in Budapest");
  for (const thread of [one, two]) {
    expect((await talk(thread, "Go on")).status).toBe("done");
    expect(sent(0)).not.toContain("Mimi");
  }
});

test("a correction replaces the old memory everywhere, and keeps the new one", async () => {
  const thread = crypto.randomUUID();
  await write(db, "ada", "Lives in Vienna");
  const [old] = await seek(db, "ada", "vienna");
  await talk(thread, "I moved to Budapest", remember("Lives in Budapest", "moved to Budapest", old!.memory));
  expect(await states()).toEqual([["Lives in Budapest", "active"]]);
  expect(await inThread(thread)).not.toContain("Vienna");
  expect(await inThread(thread)).toContain("Lives in Budapest");
  // A suggestion replaces nothing until the person agrees.
  const [now] = await seek(db, "ada", "budapest");
  await talk(thread, "Hm", remember("Lives in Rome", undefined, now!.memory));
  expect(await states()).toEqual([
    ["Lives in Rome", "suggested"],
    ["Lives in Budapest", "active"],
  ]);
  await accept(db, "ada", (await listMemories(db, "ada"))[0]!.id);
  expect(await states()).toEqual([["Lives in Rome", "active"]]);
  await write(db, "ada", "Lives in Århus", (await listMemories(db, "ada"))[0]!.id);
  expect(await states()).toEqual([["Lives in Århus", "active"]]);
});

test("a deleted conversation takes along what was learned there, also out of the others", async () => {
  const [one, two] = [crypto.randomUUID(), crypto.randomUUID()];
  await talk(one, "I have a cat", remember("Has a cat", "I have a cat"));
  await talk(two, "Hello");
  await deleteConversation(db, "bob", one);
  expect(await states()).toHaveLength(1);
  await deleteConversation(db, "ada", one);
  expect(await readEntries(db, one)).toEqual([]);
  expect(await states()).toEqual([]);
  expect(await inThread(two)).not.toContain("Has a cat");
});

test("the assistant deletes a memory only after a yes to its exact words", async () => {
  await write(db, "ada", "Has a cat");
  const [cat] = await seek(db, "ada", "cat");
  const wrong = { use: [{ name: "forget", input: { text: "Has a dog", memory: cat!.memory } }] };
  const right = { use: [{ name: "forget", input: { text: "Has a cat", memory: cat!.memory } }] };
  const thread = crypto.randomUUID();
  for (const [line, left] of [
    [wrong, 1],
    [right, 0],
  ] as const) {
    const { run, status, heard } = await talk(thread, "Forget the cat", line);
    expect(status).toBe("waiting");
    const asks = heard.find((p) => p.type === "ask") as Part & { type: "ask" };
    expect(asks.fields[0]).toEqual(["text", line.use[0]!.input.text]);
    await decide(db, "ada", { run: run.id, call: asks.id, yes: true });
    expect((await go(run.id, [])).status).toBe("done");
    expect(await states()).toHaveLength(left);
  }
  expect((await inThread(thread)).includes("Has a cat")).toBe(false);
});

test("a call that runs again finds its own memory, and nobody reads the memory of somebody else", async () => {
  const thread = crypto.randomUUID();
  await talk(thread, "I like tea");
  const once = { userId: "ada", threadId: thread, call: "1", text: "Likes tea", quote: "I like tea" };
  expect(await learn(db, once)).toEqual(await learn(db, once));
  expect(await states()).toHaveLength(1);
  expect(await states("bob")).toEqual([]);
  expect(await seek(db, "bob", "tea")).toEqual([]);
});

test("a full memory gives the newest first and says how many more there are", async () => {
  for (let i = 0; i < 20; i++) await write(db, "ada", `Number ${i}: ${"word ".repeat(90)}`);
  await talk(crypto.randomUUID(), "Hello");
  expect(sent(0)).toContain("Number 19");
  expect(sent(0)).not.toContain("Number 1:");
  expect(sent(0)).toMatch(/\\"more\\":\d/);
});
