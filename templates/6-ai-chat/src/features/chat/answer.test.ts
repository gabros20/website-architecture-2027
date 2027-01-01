import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { eq, sql } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { usage, windows } from "../usage/tables.server.ts";
import { answer } from "./answer.server.ts";
import type { Model } from "./model.ts";
import { addPart, type Part } from "./part.ts";
import { ask, lastRun, readEntries, readPieces, stop } from "./store.server.ts";
import { pieces, runs } from "./tables.server.ts";
import { tool, type Tool } from "./tool.server.ts";

let db: Db;
let seen: LanguageModelV4CallOptions[] = [];
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  seen = [];
  await db.delete(user);
  await db.delete(usage);
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});

const price = { input: 2, cached: 0.1, written: 2.5, output: 10 };
/** A model that says these lines one after the other. */
function model(...lines: Line[]): Model {
  const next = (request: LanguageModelV4CallOptions) => {
    seen.push(request);
    return lines[seen.length - 1] ?? { say: "Nothing more." };
  };
  return { id: "scripted", name: "Script", model: scripted(next), price, output: 100, window: 100_000 };
}
const limits = [{ key: "5h:ada", most: DOLLAR, hours: 5 }];
const ink: Record<string, Tool> = {
  find: tool({
    about: "Finds a thing",
    input: z.object({ what: z.string() }),
    run: ({ what }) => Promise.resolve(`Found ${what}`),
  }),
};
const question = (threadId: string, text: string) => ({
  id: crypto.randomUUID(),
  threadId,
  text,
  model: "scripted",
  instructions: "Be brief.",
});

async function start(threadId: string, text: string, userId = "ada") {
  const got = await ask(db, userId, question(threadId, text));
  if (typeof got === "string") throw new Error(got);
  return got.run;
}
async function talk(
  threadId: string,
  text: string,
  m: Model,
  more: { tools?: Record<string, Tool>; limits?: typeof limits } = {},
) {
  const run = await start(threadId, text);
  const heard: Part[] = [];
  const status = await answer({
    db,
    run,
    model: m,
    limits,
    onPart: (p) => heard.push(p),
    ...more,
  });
  return { run, status, heard };
}
const roles = async (threadId: string) => (await readEntries(db, threadId)).map((e) => e.message.role);
const held = async () => (await db.select().from(windows)).map((w) => w.held);
const quiet = async <T>(work: () => Promise<T>) => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    return await work();
  } finally {
    log.mockRestore();
  }
};

test("answers, and writes down the words, the cost and every piece", async () => {
  const thread = crypto.randomUUID();
  const { run, status, heard } = await talk(thread, "Hello", model({ say: "Hello Ada." }));
  expect(status).toBe("done");
  expect(heard.at(-1)).toEqual({ type: "end", status: "done" });
  expect(await roles(thread)).toEqual(["user", "assistant"]);
  const [row] = await db.select().from(usage);
  expect(row).toMatchObject({ userId: "ada", about: run.id, output: 2 });
  expect(await held()).toEqual([0]);
  const saved = await readPieces(db, "ada", run.id, 0);
  const text = saved!.rows.flatMap((r) => r.parts).flatMap((p) => (p.type === "text" ? [p.text] : []));
  expect(text.join("")).toBe("Hello Ada.");
});

test("every request begins with the whole one before it", async () => {
  const thread = crypto.randomUUID();
  const odd = { find: tool({ ...ink.find!, input: z.object({ zeta: z.string(), what: z.string(), a: z.number() }) }) };
  const m = model(
    { say: "Looking.", use: [{ name: "find", input: { zeta: "z", what: "ink", a: 1 } }] },
    { say: "Here." },
    { say: "Bye." },
  );
  await talk(thread, "Find ink", m, { tools: odd });
  await talk(thread, "Thanks", m, { tools: odd });
  const [one, two, three] = seen.map((r) => ({
    prompt: r.prompt.map((p) => JSON.stringify(p)),
    tools: JSON.stringify(r.tools),
  }));
  expect(two!.prompt.slice(0, one!.prompt.length)).toEqual(one!.prompt);
  expect(three!.prompt.slice(0, two!.prompt.length)).toEqual(two!.prompt);
  expect([two!.tools, three!.tools]).toEqual([one!.tools, one!.tools]);
  expect(three!.prompt.join("")).toContain('"zeta":"z","what":"ink","a":1');
});

test("a tool that fails, hangs on wrong input or does not exist gives the model an answer to work with", async () => {
  const thread = crypto.randomUUID();
  const tools = {
    ...ink,
    bad: tool({ about: "Fails", input: z.object({}), run: () => Promise.reject(new Error("secret host")) }),
  };
  const use = [
    { name: "bad", input: {} },
    { name: "find", input: { what: 3 } },
    { name: "gone", input: {} },
  ];
  const { status, heard } = await quiet(() => talk(thread, "Try", model({ use }, { say: "Sorry." }), { tools }));
  expect(status).toBe("done");
  expect(heard.flatMap((p) => (p.type === "result" ? [p.ok] : []))).toEqual([false, false, false]);
  const sent = JSON.stringify(seen[1]!.prompt);
  expect(sent).toContain("The tool failed");
  expect(sent).not.toContain("secret host");
});

test("a model that never stops using tools has to answer in the end", async () => {
  const again = { use: [{ name: "find", input: { what: "more" } }] };
  const { status } = await talk(
    crypto.randomUUID(),
    "Go",
    model(...Array.from({ length: 7 }, () => again), { say: "Enough." }),
    { tools: ink },
  );
  expect(status).toBe("done");
  expect(seen).toHaveLength(8);
  expect(seen.map((r) => r.toolChoice?.type)).toEqual([...Array.from({ length: 7 }, () => "auto" as const), "none"]);
});

test("stop keeps what was said, pays for it, and the conversation goes on", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Tell me everything");
  const long = model({ say: "word ".repeat(400), slow: 5 });
  const going = answer({ db, run, model: long, limits });
  await Bun.sleep(200);
  await stop(db, "bob", run.id);
  await Bun.sleep(500);
  expect((await lastRun(db, "ada", thread))!.status).toBe("working");
  await stop(db, "ada", run.id);
  expect(await going).toBe("stopped");
  expect(await roles(thread)).toEqual(["user", "assistant"]);
  expect((await db.select().from(usage))[0]!.cost).toBeGreaterThan(0);
  expect(await held()).toEqual([0]);
  expect((await talk(thread, "Shorter", model({ say: "Ok." }))).status).toBe("done");
});

test("a database that is away for a moment ends no answer, and no word is missing", async () => {
  let fails = 2;
  const shaky = new Proxy(db, {
    get(target, key) {
      if (key === "insert")
        return (table: typeof pieces) => {
          if (table === pieces && fails-- > 0) throw new Error("gone");
          return target.insert(table);
        };
      const value: unknown = Reflect.get(target, key);
      return typeof value === "function" ? (value.bind(target) as unknown) : value;
    },
  });
  const run = await start(crypto.randomUUID(), "Hello");
  // Long enough that the clock saves in the middle of it.
  const wait = tool({
    about: "Waits",
    input: z.object({}),
    async run() {
      await Bun.sleep(900);
      return "Now";
    },
  });
  const m = model({ say: "First I wait.", use: [{ name: "wait", input: {} }] }, { say: "Every word of it." });
  expect(await answer({ db: shaky, run, model: m, tools: { wait }, limits })).toBe("done");
  const saved = await db.select().from(pieces).where(eq(pieces.runId, run.id));
  for (const words of ["First I wait.", "Every word of it."]) expect(JSON.stringify(saved)).toContain(words);
  expect(JSON.stringify(saved)).toContain('"end"');
});

test("a provider that is down costs nothing, one that breaks off keeps the words", async () => {
  const thread = crypto.randomUUID();
  const down = Array.from({ length: 4 }, (): Line => ({ down: true }));
  expect((await quiet(() => talk(thread, "One", model(...down)))).status).toBe("modelDown");
  // It is free, but whoever looks for the reason finds every try.
  const free = { failed: true, cost: 0, output: 0 };
  expect(await db.select().from(usage)).toMatchObject([free, free, free, free]);
  await db.delete(usage);
  expect(await held()).toEqual([0]);
  seen = [];
  const half = Array.from({ length: 4 }, (): Line => ({ say: "Half an", breaks: true }));
  expect((await quiet(() => talk(thread, "Two", model(...half)))).status).toBe("modelDown");
  expect(await roles(thread)).toEqual(["user", "user", "assistant"]);
  // Every half answer was paid for.
  expect(await db.select().from(usage)).toHaveLength(4);
});

test("a provider that is busy for a moment is asked again, and half an answer disappears", async () => {
  const lines: Line[] = [{ status: 529 }, { say: "Half an", breaks: true }, { status: 429 }, { say: "All of it." }];
  const { status, heard, run } = await quiet(() => talk(crypto.randomUUID(), "Hi", model(...lines)));
  expect(status).toBe("done");
  expect(heard.reduce(addPart, []).filter((part) => part.type === "text")).toEqual([
    { type: "text", text: "All of it." },
  ]);
  expect(await roles(run.threadId)).toEqual(["user", "assistant"]);
});

test("a request that the provider refuses is not sent again, and one that is too long is shortened first", async () => {
  const no = await quiet(() => talk(crypto.randomUUID(), "Hi", model({ status: 400, why: "Unknown field" })));
  expect([no.status, seen.length]).toEqual(["refused", 1]);
  seen = [];
  expect((await quiet(() => talk(crypto.randomUUID(), "Hi", model({ say: "I", refuses: true })))).status).toBe(
    "refused",
  );
  expect(seen).toHaveLength(1);
  seen = [];
  const thread = crypto.randomUUID();
  await talk(thread, "The box is green", model({ say: "I see. ".repeat(2_000) }));
  seen = [];
  const long = { status: 400, why: "prompt is too long: 210000 tokens > 200000 maximum" };
  const { status } = await quiet(() => talk(thread, "Go on", model(long, { say: "A green box." }, { say: "Fine." })));
  expect(status).toBe("done");
  // The notes, for which the request had to be shorter too, and then the answer.
  expect(seen).toHaveLength(3);
  expect(JSON.stringify(seen[1]!.prompt).length).toBeLessThan(JSON.stringify(seen[0]!.prompt).length / 2);
  expect(JSON.stringify(seen[2]!.prompt)).toContain("A green box.");
  // Shortened and then busy for a moment: that is no reason to give up.
  const other = crypto.randomUUID();
  await talk(other, "The box is green", model({ say: "I see. ".repeat(2_000) }));
  const busy = { status: 429, why: "slow down" };
  const lines = [long, { say: "A green box." }, busy, { say: "Fine." }];
  seen = [];
  expect((await quiet(() => talk(other, "Go on", model(...lines)))).status).toBe("done");
  expect(seen).toHaveLength(4);
  // Nothing to shorten: then it is over, instead of the same again.
  seen = [];
  expect((await quiet(() => talk(crypto.randomUUID(), "Hi", model(long)))).status).toBe("refused");
});

test("what Postgres can't keep doesn't stop the answer", async () => {
  const odd = tool({ ...ink.find!, input: z.object({}), run: () => Promise.resolve("a\0b\ud83d") });
  const lines = [{ use: [{ name: "odd", input: {} }] }, { say: "Fi\0ne." }];
  expect((await talk(crypto.randomUUID(), "Hi \0 there", model(...lines), { tools: { odd } })).status).toBe("done");
});

test("a call that nobody can read goes back to the model", async () => {
  const raw = [{ toolCallId: "1", toolName: "find", input: '{"what": "in' }];
  const { status } = await talk(crypto.randomUUID(), "Find ink", model({ raw }, { say: "Sorry." }), { tools: ink });
  expect([status, seen.length]).toEqual(["done", 2]);
});

test("a full limit stops the answer before the model is asked", async () => {
  const { status, heard } = await talk(crypto.randomUUID(), "Hi", model(), { limits: [{ ...limits[0]!, most: 10 }] });
  expect(status).toBe("limit");
  expect(heard.at(-1)).toEqual({ type: "end", status: "limit", until: expect.any(String) as string });
  expect(seen).toEqual([]);
});

test("one answer at a time, and the same question twice is one question", async () => {
  const thread = crypto.randomUUID();
  const first = question(thread, "One");
  const [a, b] = await Promise.all([ask(db, "ada", first), ask(db, "ada", first)]);
  expect([a, b].map((x) => typeof x !== "string" && x.again)).toContain(true);
  expect([a, b].map((x) => typeof x !== "string" && x.again)).toContain(false);
  expect(await ask(db, "ada", question(thread, "Two"))).toBe("busy");
  expect(await roles(thread)).toEqual(["user"]);
});

test("nobody reaches the conversation of somebody else", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Private");
  expect(await ask(db, "bob", question(thread, "Let me in"))).toBe("missing");
  expect(await ask(db, "bob", { ...question(crypto.randomUUID(), "Same number"), id: run.id })).toBe("busy");
  expect(await lastRun(db, "bob", thread)).toBeUndefined();
  expect(await readPieces(db, "bob", run.id, 0)).toBeUndefined();
});

test("a server that died in the middle of a tool leaves a conversation that still works", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Find ink");
  const inside = Promise.withResolvers<void>();
  const late = Promise.withResolvers<string>();
  const hangs = tool({
    about: "Hangs",
    input: z.object({}),
    run: () => {
      inside.resolve();
      return late.promise;
    },
  });
  const dead = answer({
    db,
    run,
    model: model({ use: [{ name: "hangs", input: {} }] }),
    tools: { hangs },
    limits,
  });
  await inside.promise;
  await db
    .update(runs)
    .set({ beat: sql`now() - interval '1 minute'` })
    .where(eq(runs.id, run.id));
  // Somebody asks again before the old server gives its next sign of life.
  const next = await start(thread, "Still there?");
  late.resolve("Late");
  expect(["interrupted", "stopped"]).toContain(await dead);
  expect(await roles(thread)).toEqual(["user", "assistant", "tool", "user"]);
  seen = [];
  expect(await answer({ db, run: next, model: model({ say: "Yes." }), limits })).toBe("done");
  expect(await roles(thread)).toEqual(["user", "assistant", "tool", "user", "assistant"]);
});

test("a small budget buys a shorter answer, and one that was cut off never looks whole", async () => {
  const long = (line: Line) => ({ ...model(line), output: 16_000 });
  const few = { limits: [{ ...limits[0]!, most: 0.1 * DOLLAR }] };
  expect((await talk(crypto.randomUUID(), "Hi", long({ say: "All of it." }), few)).status).toBe("done");
  expect(seen[0]!.maxOutputTokens).toBeLessThan(10_000);
  seen = [];
  const thread = crypto.randomUUID();
  expect((await talk(thread, "Hi", long({ say: "Half of", cut: true }), few)).status).toBe("limit");
  expect(await roles(thread)).toEqual(["user", "assistant"]);
  seen = [];
  expect((await talk(crypto.randomUUID(), "Hi", model({ say: "Half of", cut: true }))).status).toBe("interrupted");
});

test("an answer that reads more than fits goes on from notes", async () => {
  const thread = crypto.randomUUID();
  const page = "The ink dries slowly on this paper. ".repeat(200);
  const read = tool({ about: "Reads", input: z.object({}), run: () => Promise.resolve(page) });
  const round: Line = { use: [{ name: "read", input: {} }] };
  const m = { ...model(round, round, { say: "Read two pages." }, round, { say: "All done." }), window: 5_500 };
  const { status, heard } = await talk(thread, "Read order 77-X", m, { tools: { read } });
  expect(status).toBe("done");
  expect(heard.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("")).toBe("All done.");
  const after = JSON.stringify(seen[3]!.prompt);
  for (const kept of ["Read two pages.", "77-X"]) expect(after).toContain(kept);
  expect(after).not.toContain("dries slowly");
  // The conversation is still whole.
  expect(await roles(thread)).toHaveLength(8);
  expect(await db.select().from(usage)).toHaveLength(5);
});
