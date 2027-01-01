import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { and, eq, sql } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { onlyPeople } from "../account/people.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { usage, windows } from "../usage/tables.server.ts";
import type { Model } from "../chat/model.ts";
import { addPart, type Part } from "../chat/part.ts";
import { ask, readEntries, readPieces, readTurns, wordsOf } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { Later, tool, type Tool } from "../chat/tool.server.ts";
import { askPart } from "../chat/view.ts";
import { shapeOf } from "./operate.server.ts";
import type { Traits } from "./policy.ts";
import {
  answerCall,
  claim,
  decide,
  dropRule,
  expire,
  fold,
  listRules,
  readOperations,
  say,
  savePiece,
  stop,
  toDo,
  UNKNOWN,
} from "./store.server.ts";
import { operations, rules } from "./tables.server.ts";
import { work, type Setup } from "./work.server.ts";

let db: Db;
let seen: LanguageModelV4CallOptions[] = [];
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  seen = [];
  await onlyPeople(db, "ada", "bob");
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
/** One that says the same whenever it is asked. */
const always = (line: Line) => model(...Array.from({ length: 99 }, (): Line => line));
const limits = [{ key: "5h:ada", most: DOLLAR, hours: 5 }];
const ink: Record<string, Tool> = {
  find: tool({
    about: "Finds a thing",
    risk: "read",
    gives: [],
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
async function talk(threadId: string, text: string, m: Model, more: Partial<Setup> = {}) {
  const run = await start(threadId, text);
  return { run, ...(await go(run.id, m, more)) };
}
/** One server working on a run. */
async function go(id: string, m: Model, more: Partial<Setup> = {}) {
  const heard: Part[] = [];
  const status = await work(db, id, () => ({ model: m, limits, ...more }), { onPart: (p) => heard.push(p) });
  return { status, heard };
}
const statusOf = async (id: string) => (await db.select().from(runs).where(eq(runs.id, id)))[0]!.status;
const whyOf = async (id: string) => (await db.select().from(runs).where(eq(runs.id, id)))[0]!.why;
const lastOf = async (id: string) => (await readPieces(db, "ada", id, 0))!.rows.at(-1)?.parts.at(-1);
const roles = async (threadId: string) => (await readEntries(db, threadId)).map((e) => e.message.role);
const held = async () => (await db.select().from(windows)).map((w) => w.held);
const contents = async (threadId: string) =>
  (await readEntries(db, threadId)).map(({ message: { content } }) =>
    typeof content === "string"
      ? content
      : content.map((part) => (part.type === "text" ? part.text : part.type)).join(),
  );

const quiet = async <T>(does: () => Promise<T>) => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    return await does();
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
  const odd = { find: { ...ink.find!, input: z.object({ zeta: z.string(), what: z.string(), a: z.number() }) } };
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
    bad: tool({
      about: "Fails",
      risk: "read",
      gives: [],
      input: z.object({}),
      run: () => Promise.reject(new Error("secret host")),
    }),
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
    model(...Array.from({ length: 29 }, () => again), { say: "Enough." }),
    { tools: ink },
  );
  expect(status).toBe("done");
  expect(seen).toHaveLength(30);
  expect(seen.map((r) => r.toolChoice?.type)).toEqual([...Array.from({ length: 29 }, () => "auto" as const), "none"]);
});

test("stop keeps what was said, pays for it, and the conversation goes on", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Tell me everything");
  const long = model({ say: "word ".repeat(400), slow: 5 });
  const going = go(run.id, long);
  await Bun.sleep(200);
  await stop(db, "bob", run.id);
  await Bun.sleep(500);
  expect(await statusOf(run.id)).toBe("working");
  await stop(db, "ada", run.id);
  expect((await going).status).toBe("stopped");
  expect(await roles(thread)).toEqual(["user", "assistant"]);
  expect((await db.select().from(usage))[0]!.cost).toBeGreaterThan(0);
  expect(await held()).toEqual([0]);
  expect((await talk(thread, "Shorter", model({ say: "Ok." }))).status).toBe("done");
});

test("somebody who may not act any more gets no next step, and no tool that was asked for meanwhile", async () => {
  // Asked before a step and before its tools. They are suspended while the model writes the second step.
  let yes = 3;
  const may = () => Promise.resolve(yes-- > 0);
  const [act, thread] = [counter(), crypto.randomUUID()];
  const m = model(calls("act", { to: "bob" }), calls("act", { to: "eve" }), { say: "All done." });
  expect((await talk(thread, "Act", m, { tools: act.tools, may })).status).toBe("stopped");
  expect(act.ran).toEqual([{ to: "bob" }]);
  const costs = await db.$count(usage);
  expect(costs).toBe(2);
  expect((await talk(thread, "Again", model({ say: "Ok." }), { may })).status).toBe("stopped");
  expect(await db.$count(usage)).toBe(costs);
  yes = 3;
  expect((await talk(thread, "And now?", model({ say: "Ok." }), { may })).status).toBe("done");
});

test("a provider that is down costs nothing, one that breaks off keeps the words", async () => {
  const thread = crypto.randomUUID();
  expect((await quiet(() => talk(thread, "One", always({ down: true })))).status).toBe("modelDown");
  // It is free, but whoever looks for the reason finds every try.
  const free = { failed: true, cost: 0, output: 0 };
  expect(await db.select().from(usage)).toMatchObject([free, free, free, free, free, free]);
  await db.delete(usage);
  expect(await held()).toEqual([0]);
  seen = [];
  expect((await quiet(() => talk(thread, "Two", always({ say: "Half an", breaks: true })))).status).toBe("modelDown");
  expect(await roles(thread)).toEqual(["user", "user", "assistant"]);
  // Every half answer was paid for.
  expect(await db.select().from(usage)).toHaveLength(6);
});

test("what may have cost something is never free: silence, a broken line, a stop before the first word", async () => {
  const guessed = { cost: expect.any(Number) as number, reported: false, output: 0 };
  const costs = async () => (await db.select().from(usage)).map(({ cost }) => cost > 0);
  const quick = { ...model({ silent: true }, { say: "Here." }), patience: 0.05 };
  await quiet(() => talk(crypto.randomUUID(), "Hi", quick));
  expect(await db.select().from(usage)).toMatchObject([{ ...guessed, failed: true }, { failed: false }]);
  expect(await costs()).toEqual([true, true]);
  await db.delete(usage);
  seen = [];
  await quiet(() => talk(crypto.randomUUID(), "Hi", model({ breaks: true }, { say: "Here." })));
  expect(await costs()).toEqual([true, true]);
  await db.delete(usage);
  seen = [];
  const run = await start(crypto.randomUUID(), "Hi");
  const going = go(run.id, model({ silent: true }));
  while (!seen.length) await Bun.sleep(10);
  await stop(db, "ada", run.id);
  expect((await going).status).toBe("stopped");
  expect(await costs()).toEqual([true]);
  expect(await held()).toEqual([0]);
}, 20_000);

test("a provider that says no numbers isn't free", async () => {
  await talk(crypto.randomUUID(), "Hi", model({ say: "Some words here.", uncounted: true }));
  const [row] = await db.select().from(usage);
  expect(row).toMatchObject({ failed: false, reported: false });
  expect(Math.min(row!.cost, row!.fresh, row!.output)).toBeGreaterThan(0);
});

test("a provider that is busy for a moment is asked again, and half an answer disappears", async () => {
  const lines: Line[] = [{ status: 529 }, { say: "Half an", breaks: true }, {}, { status: 429 }, { say: "All of it." }];
  const { run, status, heard } = await quiet(() => talk(crypto.randomUUID(), "Hi", model(...lines)));
  expect(status).toBe("done");
  expect(heard.reduce(addPart, []).filter((part) => part.type === "text")).toEqual([
    { type: "text", text: "All of it." },
  ]);
  expect(await roles(run.threadId)).toEqual(["user", "assistant"]);
});

test("a model that goes silent is left after a while, before its first word and after it", async () => {
  const quick = { ...model({ silent: true }, { say: "Here." }), patience: 0.05 };
  const { status } = await quiet(() => talk(crypto.randomUUID(), "Hi", quick));
  expect(status).toBe("done");
  seen = [];
  // Every try takes minutes, so it gets one more and not five.
  const silent = await quiet(() =>
    talk(crypto.randomUUID(), "Hi", { ...always({ say: "Hal", silent: true }), patience: 0.05 }),
  );
  expect([silent.status, seen.length]).toEqual(["modelDown", 2]);
}, 20_000);

test("what the provider refuses is not sent again", async () => {
  const no = await quiet(() => talk(crypto.randomUUID(), "Hi", model({ status: 400, why: "Unknown field" })));
  expect([no.status, seen.length, await whyOf(no.run.id)]).toEqual(["refused", 1, "provider 400"]);
  seen = [];
  // Half a sentence, and a call that nobody will do: the next question must not trip over it.
  const thread = crypto.randomUUID();
  const line = { say: "I can", use: [{ name: "find", input: { what: "ink" } }], refuses: true };
  expect((await quiet(() => talk(thread, "Hi", model(line), { tools: ink }))).status).toBe("refused");
  expect(await contents(thread)).toEqual(["Hi", "I can"]);
  seen = [];
  expect((await quiet(() => talk(crypto.randomUUID(), "Hi", model({ status: 401, why: "Wrong key" })))).status).toBe(
    "modelDown",
  );
  expect(seen).toHaveLength(1);
});

test("a request that is too long for the provider is shortened, and only once in vain", async () => {
  const thread = crypto.randomUUID();
  await talk(thread, "The box is green", model({ say: "I see. ".repeat(2_000) }));
  const long = { status: 400, why: "prompt is too long: 210000 tokens > 200000 maximum" };
  seen = [];
  const { status } = await quiet(() => talk(thread, "Go on", model(long, { say: "A green box." }, { say: "Fine." })));
  expect([status, seen.length]).toEqual(["done", 3]);
  // The notes needed a shorter request too.
  expect(JSON.stringify(seen[1]!.prompt).length).toBeLessThan(JSON.stringify(seen[0]!.prompt).length / 2);
  expect(JSON.stringify(seen[2]!.prompt)).toContain("A green box.");
  seen = [];
  const short = await quiet(() => talk(crypto.randomUUID(), "Hi", model(long)));
  expect([short.status, seen.length]).toEqual(["refused", 1]);
});

const findRaw = (toolCallId: string, what: string) => ({
  toolCallId,
  toolName: "find",
  input: JSON.stringify({ what }),
});

test("calls that nobody can read go back to the model, and ids are ours when they are no good", async () => {
  const broken = [{ toolCallId: "1", toolName: "find", input: '{"what": "in' }];
  const { status } = await talk(crypto.randomUUID(), "Find", model({ raw: broken }, { say: "Sorry." }), { tools: ink });
  expect([status, seen.length]).toEqual(["done", 2]);
  // Twice the same in one answer, again in the next, and none at all.
  seen = [];
  const lines = [
    { raw: [findRaw("a", "ink"), findRaw("a", "pens")] },
    { raw: [findRaw("a", "paper"), findRaw("", "glue")] },
  ];
  const same = await talk(crypto.randomUUID(), "Find", model(...lines, { say: "Done." }), { tools: ink });
  expect(same.status).toBe("done");
  const done = await readOperations(db, [same.run.id]);
  expect(new Set(done.map((op) => op.result))).toEqual(
    new Set(["Found ink", "Found pens", "Found paper", "Found glue"]),
  );
});

const LONG = { status: 400, why: "prompt is too long: 210000 tokens > 200000 maximum" };

test("an id from before the notes is still taken, and notes that cover everything don't end in a crash", async () => {
  const lines = [{ raw: [findRaw("a", "ink")] }, LONG, { say: "It found ink." }, { raw: [findRaw("a", "pens")] }];
  const { run, status } = await quiet(() =>
    talk(crypto.randomUUID(), "Find", model(...lines, { say: "Done." }), { tools: ink }),
  );
  expect(status).toBe("done");
  expect((await readOperations(db, [run.id])).map((op) => op.result)).toEqual(["Found ink", "Found pens"]);
  seen = [];
  const still = await quiet(() =>
    talk(crypto.randomUUID(), "Find", model({ raw: [findRaw("a", "ink")] }, LONG, { say: "Ink." }, LONG), {
      tools: ink,
    }),
  );
  expect([still.status, seen.length]).toEqual(["refused", 4]);
});

test("notes don't make an old id new: whoever still holds a question from before can't say yes to another one", async () => {
  const thread = crypto.randomUUID();
  const old = { raw: [findRaw("a", "ink")] };
  const one = await talk(thread, "Find", model(old, { say: "Ink. ".repeat(2_000) }), { tools: ink });
  seen = [];
  const lines = [LONG, { say: "It found ink." }, { raw: [findRaw("a", "pens")] }, { say: "Done." }];
  const two = await quiet(() => talk(thread, "Go on", model(...lines), { tools: ink }));
  expect([one.status, two.status]).toEqual(["done", "done"]);
  // The model didn't see the first call any more.
  expect(JSON.stringify(seen.at(-2)!.prompt)).not.toContain("Found ink");
  const ids = (await readOperations(db, [one.run.id, two.run.id])).map((op) => op.callId);
  expect([ids.length, new Set(ids).size]).toEqual([2, 2]);
});

test("a window that is smaller than we were told doesn't lock the conversation", async () => {
  const thread = crypto.randomUUID();
  await talk(thread, "The box is green", model({ say: "I see. ".repeat(2_000) }));
  seen = [];
  const small = { ...model(LONG, { say: "A green box." }, { say: "Fine." }), window: 5_000 };
  const { status } = await quiet(() => talk(thread, "Go on", small));
  expect([status, seen.length]).toEqual(["done", 3]);
});

test("a server that goes in the middle of half an answer doesn't make it a whole one", async () => {
  const run = await start(crypto.randomUUID(), "Hi");
  const leave = new AbortController();
  const half = model({ say: "Half an", cut: true });
  const going = { leave: leave.signal, onPart: () => leave.abort() };
  expect(await work(db, run.id, () => ({ model: half, limits }), going)).toBe("interrupted");
  expect(await statusOf(run.id)).toBe("interrupted");
});

test("an answer that was all thinking isn't bought again", async () => {
  const { status } = await talk(crypto.randomUUID(), "Hi", model({ cut: true }));
  expect([status, seen.length]).toEqual(["interrupted", 1]);
});

test("the next server knows how often the provider has failed already", async () => {
  const run = await start(crypto.randomUUID(), "Hi");
  const leave = { now: new AbortController() };
  const down = always({ say: "Half", breaks: true });
  let status: string | undefined = "working";
  for (let servers = 0; servers < 20 && status === "working"; servers++) {
    leave.now = new AbortController();
    const { signal } = leave.now;
    status = await quiet(() =>
      work(db, run.id, () => ({ model: down, limits }), {
        leave: signal,
        onPart: (part) => part.type === "text" && leave.now.abort(),
      }),
    );
  }
  expect([status, seen.length]).toEqual(["modelDown", 6]);
}, 20_000);

test("an answer that was told to stop takes no more words: they are the next question", async () => {
  const run = await start(crypto.randomUUID(), "Hi");
  const slow = model({ say: "one two three four five six", slow: 100 });
  const going = go(run.id, slow);
  while (!(await db.select().from(runs).where(eq(runs.id, run.id)))[0]!.lease) await Bun.sleep(5);
  expect(await say(db, "ada", run.id, "Before")).toBe(true);
  await stop(db, "ada", run.id);
  const said = await say(db, "ada", run.id, "After");
  expect([said, (await going).status]).toEqual([false, "stopped"]);
});

test("stop in the middle of a tool: the next question says that it may have happened", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Send it");
  const send = tool({
    about: "Sends",
    risk: "safe_write",
    input: z.object({}),
    run: async (_, { signal }) => {
      await stop(db, "ada", run.id);
      await new Promise((_done, no) => signal.addEventListener("abort", () => no(new Error("Stopped"))));
      return "";
    },
  });
  const m = model({ use: [{ name: "send", input: {} }] }, { say: "Fine." });
  expect((await quiet(() => go(run.id, m, { tools: { send } }))).status).toBe("stopped");
  expect((await readOperations(db, [run.id]))[0]!.status).toBe("unknown");
  await talk(thread, "Go on", m);
  expect(JSON.stringify(seen.at(-1)!.prompt)).toContain(JSON.stringify(UNKNOWN).slice(1, -1));
});

test("what Postgres can't keep doesn't stop the answer", async () => {
  const odd = { ...ink.find!, input: z.object({}), run: () => Promise.resolve("a\0b\ud83d") };
  const lines = [{ use: [{ name: "odd", input: {} }] }, { say: "Fi\0ne." }];
  const { run, status } = await talk(crypto.randomUUID(), "Hi \0 there", model(...lines), { tools: { odd } });
  expect(status).toBe("done");
  expect((await readOperations(db, [run.id]))[0]!.result).toBe("ab\ufffd");
});

test("the same call with the same result over and over hears that it leads nowhere", async () => {
  const use = [{ name: "find", input: { what: "ink" } }];
  await talk(crypto.randomUUID(), "Hi", model({ use }, { use }, { use }, { say: "I give up." }), { tools: ink });
  const heard = seen.map((request) => JSON.stringify(request.prompt.at(-1)));
  expect(heard.map((text) => text.includes("Do something else"))).toEqual([false, false, false, true]);
});

test("a server that has to stop gives its run back in the middle of a step, and nobody takes that for a crash", async () => {
  const run = await start(crypto.randomUUID(), "Hi");
  const leave = new AbortController();
  const slow = model({ say: "one two three", slow: 10_000 });
  const working = work(db, run.id, () => ({ model: slow, limits }), { leave: leave.signal });
  await Bun.sleep(100);
  leave.abort();
  expect(await working).toBe("working");
  expect(await claim(db, run.id)).toMatchObject({ crashes: 0 });
}, 20_000);

test("when the money is gone, there is a last short answer about what came out so far", async () => {
  const use = [{ name: "find", input: { what: "ink" } }];
  const costs = { ...model({ say: "word ".repeat(2_000), use }, { say: "So far: ink." }), output: 16_000 };
  // After the first call there is too little for another one of a useful length.
  const few = { tools: ink, limits: [{ ...limits[0]!, most: 0.06 * DOLLAR }] };
  const { run, status } = await talk(crypto.randomUUID(), "Hi", costs, few);
  expect(status).toBe("limit");
  expect(seen.map((request) => request.toolChoice?.type)).toEqual(["auto", "none"]);
  expect((await contents(run.threadId)).at(-1)).toBe("So far: ink.");
  expect(await whyOf(run.id)).toBe(limits[0]!.key);
});

test("whatever the budget is, an answer that has begun ends with words and not with what a tool gave", async () => {
  const long = tool({
    about: "Finds a lot",
    risk: "read",
    gives: [],
    input: z.object({ what: z.string() }),
    run: () => Promise.resolve("ink and paper ".repeat(1_000)),
  });
  const use = [{ name: "find", input: { what: "ink" } }];
  for (let cents = 6; cents < 40; cents += 2) {
    // It would go on for ever.
    const line = (request: LanguageModelV4CallOptions) =>
      request.toolChoice?.type === "none" ? { say: "So far: ink." } : { use };
    const m = { ...model(), model: scripted(line), output: 16_000 };
    const few = { tools: { find: long }, limits: [{ key: `test:${cents}`, most: (cents / 100) * DOLLAR, hours: 5 }] };
    const { run } = await talk(crypto.randomUUID(), "Hi", m, few);
    expect([cents, (await roles(run.threadId)).at(-1)]).toEqual([cents, "assistant"]);
  }
});

test("somebody with many runs doesn't make the others wait for all of them", async () => {
  for (const text of ["One", "Two", "Three"]) await start(crypto.randomUUID(), text);
  const bob = await start(crypto.randomUUID(), "Mine", "bob");
  expect(await toDo(db, 2)).toContain(bob.id);
});

test("a yes that had to wait for too long is none any more", async () => {
  const mails: string[] = [];
  const send = tool({
    about: "Sends",
    risk: "confirm",
    input: z.object({}),
    run: () => Promise.resolve(String(mails.push("sent"))),
  });
  const m = model({ use: [{ name: "send", input: {} }] }, { say: "Fine." });
  const { run, status } = await talk(crypto.randomUUID(), "Send", m, { tools: { send } });
  expect(status).toBe("waiting");
  const [op] = await readOperations(db, [run.id]);
  await decide(db, "ada", { run: run.id, call: op!.callId, yes: true });
  await db.update(operations).set({ expiresAt: sql`now() - interval '1 minute'` });
  expect((await go(run.id, m, { tools: { send } })).status).toBe("done");
  expect(mails).toEqual([]);
});

test("the pieces of an old answer become one, and whoever listens later still gets everything", async () => {
  const { run } = await talk(crypto.randomUUID(), "Hi", model({ say: "one two three four five", slow: 400 }));
  const before = await readPieces(db, "ada", run.id, 0);
  expect(before!.rows.length).toBeGreaterThan(2);
  expect(await fold(db)).toBe(0);
  await db.update(runs).set({ endedAt: sql`now() - interval '2 hours'` });
  expect(await fold(db)).toBe(1);
  const after = await readPieces(db, "ada", run.id, 0);
  expect(after!.rows).toHaveLength(2);
  const [then, now] = [before!, after!].map(({ rows }) => rows.flatMap((row) => row.parts).reduce(addPart, []));
  expect(now).toEqual(then);
  expect(await fold(db)).toBe(0);
}, 20_000);

test("a full limit stops the answer before the model is asked", async () => {
  const few = { limits: [{ ...limits[0]!, most: 10 }] };
  const { run, status, heard } = await talk(crypto.randomUUID(), "Hi", model(), few);
  expect([status, await whyOf(run.id)]).toEqual(["limit", limits[0]!.key]);
  expect(heard.at(-1)).toEqual({ type: "end", status: "limit", until: expect.any(String) as string });
  expect(seen).toEqual([]);
});

test("a small budget buys a shorter answer, and one that was cut off never looks whole", async () => {
  const long = (line: Line) => ({ ...model(line), output: 16_000 });
  const few = { limits: [{ ...limits[0]!, most: 0.1 * DOLLAR }] };
  expect((await talk(crypto.randomUUID(), "Hi", long({ say: "All of it." }), few)).status).toBe("done");
  const room = seen[0]!.maxOutputTokens!;
  expect(room).toBeGreaterThan(8_000);
  expect(room).toBeLessThan(10_000);
  // The money was the reason, or the answer was too long for the model.
  seen = [];
  const thread = crypto.randomUUID();
  expect((await talk(thread, "Hi", long({ say: "Half of", cut: true }), few)).status).toBe("limit");
  expect(await roles(thread)).toEqual(["user", "assistant"]);
  seen = [];
  expect((await talk(crypto.randomUUID(), "Hi", model({ say: "Half of", cut: true }))).status).toBe("interrupted");
  expect(new Set(await held())).toEqual(new Set([0]));
});

test("an answer waits for money that another one has put aside, and stop ends the waiting", async () => {
  const slow = { ...model({ say: "One two three four", slow: 60 }), output: 60_000 };
  const both = { limits: [{ ...limits[0]!, most: 0.605 * DOLLAR }] };
  const all = await Promise.all([1, 2, 3].map((i) => talk(crypto.randomUUID(), `Hi ${i}`, slow, both)));
  expect(all.map((one) => one.status)).toEqual(["done", "done", "done"]);

  await db.update(windows).set({ used: 0, held: 0.6 * DOLLAR });
  const run = await start(crypto.randomUUID(), "Hi");
  const going = go(run.id, slow, both);
  await Bun.sleep(100);
  await stop(db, "ada", run.id);
  expect((await going).status).toBe("stopped");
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
  expect(await readTurns(db, "bob", thread)).toBeUndefined();
  expect(await readPieces(db, "bob", run.id, 0)).toBeUndefined();
});

// What follows is about servers that die, and about people who decide.

const calls = (name: string, ...inputs: unknown[]): Line => ({ use: inputs.map((input) => ({ name, input })) });
/** A tool that changes something, counts, and can hang until the server is gone. */
function counter(traits: Traits = { risk: "safe_write" }) {
  const count = { ran: [] as unknown[], keys: new Set<string>(), hang: false, inside: Promise.withResolvers<void>() };
  const run = async (input: { to: string }, { key }: { key: string }) => {
    count.ran.push(input);
    count.keys.add(key);
    count.inside.resolve();
    if (count.hang) await new Promise(() => {});
    return `Done for ${input.to}`;
  };
  return Object.assign(count, {
    tools: { act: { about: "Acts", input: z.object({ to: z.string() }), ...traits, run } as unknown as Tool },
  });
}
const reads = (gives: "strangers" | "private") =>
  tool({ about: "Reads", risk: "read", gives: [gives], input: z.object({}), run: () => Promise.resolve("Text") });
/** Half a minute passes without a sign of life. */
const dies = (id: string) =>
  db
    .update(runs)
    .set({ until: sql`now() - interval '1 second'` })
    .where(eq(runs.id, id));
const wait = async (traits: Traits, thread: string = crypto.randomUUID(), input = { to: "bob" }) => {
  const act = counter(traits);
  const m = model(calls("act", input), { say: "All done." });
  const { run, status, heard } = await talk(thread, "Act", m, { tools: act.tools });
  const [op] = await readOperations(db, [run.id]);
  return { act, m, run, status, heard, thread, call: op!.callId };
};

test("a server dies during a tool: one that can be repeated runs again, any other one never does", async () => {
  for (const repeatable of [true, false]) {
    seen = [];
    const thread = crypto.randomUUID();
    const run = await start(thread, "Act");
    const act = counter({ risk: "safe_write", repeatable });
    act.hang = true;
    const m = model(calls("act", { to: "bob" }), { say: "All done." });
    void go(run.id, m, act);
    await act.inside.promise;
    expect(await toDo(db)).toEqual([]);
    await dies(run.id);
    expect(await toDo(db)).toEqual([run.id]);
    act.hang = false;
    const { status, heard } = await go(run.id, m, act);
    expect(status).toBe("done");
    expect(act.ran).toHaveLength(repeatable ? 2 : 1);
    expect(act.keys.size).toBe(1);
    expect(heard[0]).toMatchObject({ type: "all", parts: [{ type: "tool", name: "act" }] });
    const result = heard.find((p) => p.type === "result");
    expect(result).toMatchObject(repeatable ? { ok: true } : { ok: false, why: "unknown" });
    expect(JSON.stringify(seen[1]!.prompt)).toContain(repeatable ? "Done for bob" : "may or may not have happened");
    expect(await roles(thread)).toEqual(["user", "assistant", "tool", "assistant"]);
    await db.delete(threads);
  }
});

test("a server dies before a tool, or right after it: it runs once", async () => {
  for (const when of ["ready", "done"] as const) {
    seen = [];
    const run = await start(crypto.randomUUID(), "Act");
    const act = counter();
    const m = model(calls("act", { to: "bob" }), { say: "All done." });
    // The state a dead server leaves: the call is written down, and so is what came of it.
    const lost = await claim(db, run.id);
    const made = { type: "tool-call" as const, toolCallId: "1", toolName: "act", input: { to: "bob" } };
    const { stepped } = await import("./store.server.ts");
    await db.transaction((tx) => stepped(tx, lost!, [{ role: "assistant", content: [made] }]));
    const row = { runId: run.id, callId: "1", tool: "act", input: { to: "bob" }, expiresAt: new Date() };
    await db.insert(operations).values({ ...row, status: when, result: when === "done" ? "Done before" : null });
    await dies(run.id);
    seen.push({} as LanguageModelV4CallOptions);
    expect((await go(run.id, m, act)).status).toBe("done");
    expect(act.ran).toHaveLength(when === "done" ? 0 : 1);
    expect(JSON.stringify(seen[1]!.prompt)).toContain(when === "done" ? "Done before" : "Done for bob");
    await db.delete(threads);
  }
});

test("whoever deletes their account ends the answer, and what it cost stays in the books", async () => {
  const [run, other] = [await start(crypto.randomUUID(), "Hello"), await start(crypto.randomUUID(), "Hi", "bob")];
  const inside = Promise.withResolvers<void>();
  const slow = model({ say: "Nobody hears this ".repeat(300), slow: 5 });
  const going = work(db, run.id, () => ({ model: slow, limits }), { onPart: () => inside.resolve() });
  await inside.promise;
  await db.delete(user).where(eq(user.id, "ada"));
  const began = Date.now();
  expect(await going).toBeUndefined();
  expect(Date.now() - began).toBeLessThan(4000);
  const [cost] = await db.select().from(usage);
  expect(cost).toMatchObject({ userId: null });
  expect(cost!.cost).toBeGreaterThan(0);
  expect(await db.select().from(threads)).toHaveLength(1);
  expect(await statusOf(other.id)).toBe("working");
});

test("a server that comes back late can't write any more, and what it paid for is counted", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Hello");
  const inside = Promise.withResolvers<void>();
  const slow = model({ say: "Too late ".repeat(150), slow: 5 });
  const old = work(db, run.id, () => ({ model: slow, limits }), { onPart: () => inside.resolve() });
  await inside.promise;
  await dies(run.id);
  expect((await go(run.id, model({}, { say: "Hello Ada." }))).status).toBe("done");
  expect(await old).toBeUndefined();
  expect(await roles(thread)).toEqual(["user", "assistant"]);
  expect(JSON.stringify(await readEntries(db, thread))).not.toContain("Too late");
  expect(await db.select().from(usage)).toHaveLength(2);
  expect(await held()).toEqual([0]);
});

test("ten servers, one run: one of them works", async () => {
  const run = await start(crypto.randomUUID(), "Hello");
  const all = await Promise.all(Array.from({ length: 10 }, () => claim(db, run.id)));
  expect(all.filter(Boolean)).toHaveLength(1);
  const mineNow = all.find(Boolean)!;
  expect(await savePiece(db, mineNow, 1, [])).toBe(true);
  await expect(savePiece(db, { ...mineNow, lease: 0 }, 2, [])).rejects.toThrow();
});

test("a run that kills every server is given up", async () => {
  const run = await start(crypto.randomUUID(), "Hello");
  for (let i = 0; i < 4; i++) {
    expect(await claim(db, run.id)).toBeDefined();
    await dies(run.id);
  }
  expect(await claim(db, run.id)).toBeUndefined();
  expect([await statusOf(run.id), await whyOf(run.id)]).toEqual(["interrupted", "crashes"]);
});

test("when the time of a host is up, the next one goes on after the last step", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Find ink");
  const m = model(calls("find", { what: "ink" }), { say: "Here it is." });
  const setup = () => ({ model: m, limits, tools: ink });
  // No time at all: it takes the run and gives it back.
  expect(await work(db, run.id, setup, { seconds: -1 })).toBe("working");
  expect(await toDo(db)).toEqual([run.id]);
  expect(seen).toHaveLength(0);
  expect((await go(run.id, m, { tools: ink })).status).toBe("done");
  expect(await roles(thread)).toEqual(["user", "assistant", "tool", "assistant"]);
});

test("a server that is told to go gives its run back after the step, and nothing waits for half a minute", async () => {
  const run = await start(crypto.randomUUID(), "Find ink");
  const m = model(calls("find", { what: "ink" }), { say: "Here it is." });
  const leave = new AbortController();
  const find = { ...ink.find!, run: () => (leave.abort(), Promise.resolve("Found ink")) };
  const setup = () => ({ model: m, limits, tools: { find } });
  expect(await work(db, run.id, setup, { leave: leave.signal })).toBe("working");
  expect(await toDo(db)).toEqual([run.id]);
  expect((await go(run.id, m, { tools: ink })).status).toBe("done");
  expect(seen).toHaveLength(2);
});

test("waits for a yes, does exactly what was asked, and only once", async () => {
  const { act, m, run, status, heard, thread, call } = await wait({ risk: "confirm" });
  expect(status).toBe("waiting");
  expect(act.ran).toEqual([]);
  expect(heard).toContainEqual({ type: "ask", id: call, name: "act", fields: [["to", "bob"]] });
  expect((await readTurns(db, "ada", thread))!.turns[0]!.parts.at(-1)).toMatchObject({ type: "ask", id: call });
  // Nobody takes it while it waits, and nobody else decides.
  expect(await toDo(db)).toEqual([]);
  await expect(decide(db, "bob", { run: run.id, call, yes: true })).rejects.toThrow("decided");
  await expect(decide(db, "ada", { run: run.id, call: "other", yes: true })).rejects.toThrow("decided");
  const twice = await Promise.allSettled([1, 2].map(() => decide(db, "ada", { run: run.id, call, yes: true })));
  expect(twice.map((t) => t.status).toSorted()).toEqual(["fulfilled", "rejected"]);
  expect((await go(run.id, m, act)).status).toBe("done");
  expect(act.ran).toEqual([{ to: "bob" }]);
  await expect(decide(db, "ada", { run: run.id, call, yes: true })).rejects.toThrow("decided");
  expect(await roles(thread)).toEqual(["user", "assistant", "tool", "assistant"]);
});

test("a tool that says nothing about itself has to ask, and one that is switched off never runs", async () => {
  expect((await wait({})).status).toBe("waiting");
  seen = [];
  const { status, act, heard } = await wait({ risk: "deny" });
  expect(status).toBe("done");
  expect(act.ran).toEqual([]);
  expect(heard.find((p) => p.type === "result")).toMatchObject({ ok: false, why: "refused" });
});

test("a no is told to the model, and a yes that comes too late counts as nothing", async () => {
  const no = await wait({ risk: "confirm" });
  expect(await decide(db, "ada", { run: no.run.id, call: no.call, yes: false })).toBe(true);
  expect((await go(no.run.id, no.m, no.act)).status).toBe("done");
  expect(no.act.ran).toEqual([]);
  expect(JSON.stringify(seen.at(-1)!.prompt)).toContain("The person said no");
  seen = [];
  const late = await wait({ risk: "confirm" });
  await db.update(operations).set({ expiresAt: new Date(Date.now() - 1000) });
  await decide(db, "ada", { run: late.run.id, call: late.call, yes: true, always: true });
  expect((await go(late.run.id, late.m, late.act)).status).toBe("done");
  expect(late.act.ran).toEqual([]);
  expect(await db.select().from(rules)).toEqual([]);
});

test("'don't ask again' is for this person and this tool", async () => {
  const first = await wait({ risk: "confirm" });
  await decide(db, "ada", { run: first.run.id, call: first.call, yes: true, always: true });
  expect(await db.select().from(rules)).toMatchObject([{ userId: "ada", tool: "act" }]);
  seen = [];
  const second = await wait({ risk: "confirm" });
  expect(second.status).toBe("done");
  expect(second.act.ran).toHaveLength(1);
});

const asks = async (traits: Traits = { risk: "confirm" }) => (await wait(traits)).status === "waiting";
test("'don't ask again' ends after 90 days, when the tool becomes another one, or when the person takes it back", async () => {
  const allow = async () => {
    await db.delete(rules);
    seen = [];
    const { run, call } = await wait({ risk: "confirm" });
    await decide(db, "ada", { run: run.id, call, yes: true, always: true });
    seen = [];
  };
  await allow();
  expect(await asks({ risk: "confirm", sends: true })).toBe(true);
  await allow();
  await db.update(rules).set({ createdAt: new Date(Date.now() - 91 * 86_400_000) });
  expect(await listRules(db, "ada")).toEqual([]);
  expect(await asks()).toBe(true);
  await allow();
  const [rule] = await listRules(db, "ada");
  expect(Math.round((rule!.until.getTime() - Date.now()) / 86_400_000)).toBe(90);
  expect(await listRules(db, "bob")).toEqual([]);
  await dropRule(db, "bob", "act");
  expect(await asks()).toBe(false);
  await dropRule(db, "ada", "act");
  seen = [];
  expect(await asks()).toBe(true);
});

test("a tool that asks each time does so whatever the person said before, and offers nothing else", async () => {
  await db
    .insert(rules)
    .values({ userId: "ada", tool: "act", shape: shapeOf(counter({ risk: "confirm_each" }).tools.act) });
  const { status, heard, run, call } = await wait({ risk: "confirm_each" });
  expect(status).toBe("waiting");
  expect(heard.find((p) => p.type === "ask")).toMatchObject({ each: true });
  await db.delete(rules);
  await decide(db, "ada", { run: run.id, call, yes: true, always: true });
  expect(await db.select().from(rules)).toEqual([]);
  seen = [];
  const other = await wait({ risk: "confirm" });
  expect(other.heard.find((p) => p.type === "ask")).not.toHaveProperty("each");
});

test("only what the person wrote counts as their words, and words of strangers make a conversation careful", async () => {
  const thread = crypto.randomUUID();
  const flag = async () => (await db.select().from(threads).where(eq(threads.id, thread)))[0]!.strangers;
  const add = (text: string, by?: "model" | "stranger") => ask(db, "ada", { ...question(thread, text), by });
  const first = await add("Mine");
  if (typeof first === "string") throw new Error(first);
  // While it works, and when it is done.
  await say(db, "ada", first.run.id, "In between");
  await say(db, "ada", first.run.id, "A quote", "model");
  await go(first.run.id, always({ say: "Yes." }));
  expect([await wordsOf(db, thread), await flag()]).toEqual(["Mine\nIn between", false]);
  const second = await add("A letter", "stranger");
  if (typeof second === "string") throw new Error(second);
  expect([await wordsOf(db, thread), await flag()]).toEqual(["Mine\nIn between", true]);
  await db.update(threads).set({ strangers: false });
  await say(db, "ada", second.run.id, "Another letter", "stranger");
  expect(await flag()).toBe(true);
  // The model gets all of it.
  expect(await contents(thread)).toContain("A quote");
});

test("two calls at once: what was done stays done when the person writes something else instead of a yes", async () => {
  const thread = crypto.randomUUID();
  const act = counter({ risk: "confirm" });
  const both: Line = { use: [...calls("find", { what: "ink" }).use!, ...calls("act", { to: "bob" }).use!] };
  const { status, run } = await talk(thread, "Both", model(both), { tools: { ...ink, ...act.tools } });
  expect(status).toBe("waiting");
  const [op] = (await readOperations(db, [run.id])).filter((o) => o.tool === "act");
  seen = [];
  expect((await talk(thread, "Never mind", model({ say: "Fine." }))).status).toBe("done");
  expect(await statusOf(run.id)).toBe("stopped");
  const sent = JSON.stringify(seen[0]!.prompt);
  expect(sent).toContain("Found ink");
  expect(sent).toContain("This did not happen");
  await expect(decide(db, "ada", { run: run.id, call: op!.callId, yes: true })).rejects.toThrow("decided");
});

test("one answer with several calls keeps their order: nothing starts before what the model wanted first", async () => {
  const log: string[] = [];
  const step = (name: string, traits: Traits, run = () => Promise.resolve<unknown>(name)) =>
    tool({
      about: name,
      gives: [],
      input: z.object({}),
      ...traits,
      run: async () => {
        log.push(name);
        await Bun.sleep(5);
        log.push(`${name} over`);
        return run();
      },
    });
  const tools: Record<string, Tool> = {
    look: step("look", { risk: "read" }),
    also: step("also", { risk: "read" }),
    change: step("change", { risk: "safe_write" }),
    send: step("send", { risk: "confirm" }),
    // A long command: its result comes when it is over, and until then nobody may count on it.
    build: step("build", { risk: "safe_write" }, () => Promise.resolve(new Later(() => Promise.resolve(), true))),
    helper: step("helper", { risk: "safe_write" }, () => Promise.resolve(new Later(() => Promise.resolve()))),
  };
  const inTurn = async (...names: string[]) => {
    log.length = 0;
    seen = [];
    const m = model({ use: names.map((name) => calls(name, {}).use![0]!) }, { say: "Done." });
    const { run, status } = await talk(crypto.randomUUID(), "Go", m, { tools });
    const all = async (id = run.id) => (await readOperations(db, [id])).map((op) => op.status);
    const comes = async (name: string) => {
      const op = (await readOperations(db, [run.id])).find((one) => one.tool === name && one.status === "away")!;
      const result = { text: "over", seen: { strangers: false, private: false } };
      await db.transaction((tx) => answerCall(tx, run.id, `${run.id}:${op.callId}`, result));
      return (await go(run.id, m, { tools })).status;
    };
    return { run, m, status, all, comes };
  };

  // Reads go side by side, but never past a change.
  expect((await inTurn("look", "also", "change", "look")).status).toBe("done");
  expect(log.slice(0, 2)).toEqual(["look", "also"]);
  expect(log.slice(4)).toEqual(["change", "change over", "look", "look over"]);

  // The check waits until the installation is through.
  const long = await inTurn("build", "change", "look");
  expect([long.status, log, await long.all()]).toEqual(["away", ["build", "build over"], ["away", "ready", "ready"]]);
  expect(await long.comes("build")).toBe("done");
  expect(log.slice(2)).toEqual(["change", "change over", "look", "look over"]);

  // Helpers don't need each other.
  const helpers = await inTurn("helper", "helper", "change");
  expect([helpers.status, await helpers.all()]).toEqual(["away", ["away", "away", "done"]]);

  // Whatever comes after a question to a person may rest on its answer.
  const asked = await inTurn("look", "send", "change");
  expect([asked.status, log]).toEqual(["waiting", ["look", "look over"]]);
  const [, send] = await readOperations(db, [asked.run.id]);
  await decide(db, "ada", { run: asked.run.id, call: send!.callId, yes: true });
  expect((await go(asked.run.id, asked.m, { tools })).status).toBe("done");
  expect(log.slice(2)).toEqual(["send", "send over", "change", "change over"]);
});

test("stop ends a run that waits, and nothing of it happens later", async () => {
  const { act, run, call, m } = await wait({ risk: "confirm" });
  await stop(db, "bob", run.id);
  expect(await statusOf(run.id)).toBe("waiting");
  await stop(db, "ada", run.id);
  expect(await statusOf(run.id)).toBe("stopped");
  await expect(decide(db, "ada", { run: run.id, call, yes: true })).rejects.toThrow("decided");
  expect((await go(run.id, m, act)).status).toBeUndefined();
  expect(act.ran).toEqual([]);
  // Whoever starts to listen now hears how it stands now, not that it still waits.
  expect(await lastOf(run.id)).toEqual({ type: "end", status: "stopped" });
});

test("after a yes, while helpers are still at it, nobody hears any more that a yes is missing", async () => {
  const act = counter({ risk: "confirm" });
  const thread = crypto.randomUUID();
  const { run, status } = await talk(thread, "Both", model(calls("act", { to: "bob" }, { to: "eve" })), act);
  expect(status).toBe("waiting");
  const [helper, asked] = await readOperations(db, [run.id]);
  await db.update(operations).set({ status: "away" }).where(eq(operations.callId, helper!.callId));
  await decide(db, "ada", { run: run.id, call: asked!.callId, yes: true });
  expect(await statusOf(run.id)).toBe("away");
  expect(await lastOf(run.id)).toEqual({ type: "end", status: "away" });
});

test("words of strangers and private data in one conversation: from then on nothing leaves without a yes", async () => {
  const sends = counter({ risk: "read", sends: true });
  const tools = { ...sends.tools, page: reads("strangers"), file: reads("private") };
  await db.insert(rules).values({ userId: "ada", tool: "act", shape: shapeOf(sends.tools.act) });
  const thread = crypto.randomUUID();
  const one = await talk(thread, "Go", model(calls("page", {}), calls("act", { to: "a" }), { say: "Ok." }), { tools });
  expect(one.status).toBe("done");
  seen = [];
  // A new run, much later. The conversation still knows, and the rule of the person does not help.
  const two = await talk(thread, "Go", model(calls("file", {}), calls("act", { to: "b" })), { tools });
  expect(two.status).toBe("waiting");
  seen = [];
  // All in one breath: what is about to be read counts already.
  const m = model({ use: [calls("act", { to: "c" }), calls("page", {}), calls("file", {})].flatMap((c) => c.use!) });
  expect((await talk(crypto.randomUUID(), "Go", m, { tools })).status).toBe("waiting");
  expect(sends.ran).toEqual([{ to: "a" }]);
});

test("words in between join before the next step, never between a call and its result", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Find ink");
  const talks = tool({
    about: "Finds",
    risk: "read",
    gives: [],
    input: z.object({}),
    run: async () => {
      expect(await say(db, "bob", run.id, "Mine")).toBe(false);
      return (await say(db, "ada", run.id, "Blue, please")) ? "Found" : "Lost";
    },
  });
  const m = model(calls("find", {}), { say: "Blue ink." });
  const { status, heard } = await go(run.id, m, { tools: { find: talks } });
  expect(status).toBe("done");
  expect(await roles(thread)).toEqual(["user", "assistant", "tool", "user", "assistant"]);
  expect(heard).toContainEqual({ type: "said", text: "Blue, please" });
  expect(await say(db, "ada", run.id, "Too late")).toBe(false);
  // The page shows the same after a reload.
  const turn = (await readTurns(db, "ada", thread))!.turns[0]!;
  expect(turn.question).toBe("Find ink");
  const live = heard.reduce<Part[]>((all, part) => (part.type === "end" ? all : addPart(all, part)), []);
  expect(turn.parts).toEqual(live);
});

test("words written while a server dies in a tool wait until the tool has its result", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Act");
  const act = counter({ risk: "safe_write", repeatable: true });
  act.hang = true;
  const m = model(calls("act", { to: "bob" }), { say: "All done." });
  void go(run.id, m, act);
  await act.inside.promise;
  expect(await say(db, "ada", run.id, "And quickly")).toBe(true);
  await dies(run.id);
  act.hang = false;
  expect((await go(run.id, m, act)).status).toBe("done");
  expect(await roles(thread)).toEqual(["user", "assistant", "tool", "user", "assistant"]);
});

test("words for an answer that ends early stay for the next question", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Hi");
  await say(db, "ada", run.id, "Also the pens");
  await stop(db, "ada", run.id);
  const { run: next } = await talk(thread, "And now?", model({ say: "Pens too." }));
  expect(await contents(thread)).toEqual(["Hi", "Also the pens", "And now?", "Pens too."]);
  const turns = (await readTurns(db, "ada", thread))!.turns;
  expect(turns.map((turn) => [turn.id, turn.question])).toEqual([
    [run.id, "Hi"],
    [next.id, "And now?"],
  ]);
});

test("stop in the middle of a long call is paid for", async () => {
  const raw = [{ ...findRaw("a", "word ".repeat(2_000)), slow: 5 }];
  const run = await start(crypto.randomUUID(), "Write");
  const going = go(run.id, model({ raw }), { tools: ink });
  await Bun.sleep(150);
  await stop(db, "ada", run.id);
  expect((await going).status).toBe("stopped");
  const [row] = await db.select().from(usage);
  expect(row!.output).toBeGreaterThan(5);
});

test("words that arrive with the last sentence of an answer are still answered", async () => {
  const thread = crypto.randomUUID();
  const run = await start(thread, "Hello");
  const lines: Line[] = [{ say: "Hello." }, { say: "Blue." }];
  let said: Promise<boolean> | undefined;
  const m = model(...lines);
  const status = await work(db, run.id, () => ({ model: m, limits }), {
    onPart: () => void (said ??= say(db, "ada", run.id, "And which colour?")),
  });
  expect(await said).toBe(true);
  expect(status).toBe("done");
  expect(await roles(thread)).toEqual(["user", "assistant", "user", "assistant"]);
});

test("a tool that is gone after an update gives the model an answer instead of a crash", async () => {
  const { run, call, m } = await wait({ risk: "confirm" });
  await decide(db, "ada", { run: run.id, call, yes: true });
  expect((await quiet(() => go(run.id, m, { tools: {} }))).status).toBe("done");
  const [op] = await db
    .select()
    .from(operations)
    .where(and(eq(operations.runId, run.id), eq(operations.callId, call)));
  expect(op).toMatchObject({ status: "failed", result: "There is no such tool" });
});

test("a yes is for the tool that the person saw: one that was switched off or changed since does nothing", async () => {
  const others = [{ risk: "deny" }, { risk: "confirm", sends: true }] as const;
  for (const traits of others) {
    seen = [];
    const { run, call, m } = await wait({ risk: "confirm" });
    await decide(db, "ada", { run: run.id, call, yes: true });
    const now = counter(traits);
    expect((await go(run.id, m, now)).status).toBe("done");
    expect(now.ran).toEqual([]);
    expect(await readOperations(db, [run.id])).toMatchObject([{ status: "refused" }]);
  }
});

test("a yes that doesn't say for which tool it was does nothing", async () => {
  seen = [];
  const { run, call, m } = await wait({ risk: "confirm" });
  await decide(db, "ada", { run: run.id, call, yes: true });
  await db.update(operations).set({ shape: null }).where(eq(operations.runId, run.id));
  const now = counter({ risk: "confirm" });
  expect((await go(run.id, m, now)).status).toBe("done");
  expect(now.ran).toEqual([]);
  expect(await readOperations(db, [run.id])).toMatchObject([{ status: "refused" }]);
});

test("a call that had to wait is looked at again before it runs", async () => {
  const [mail, act] = [counter({ risk: "confirm" }), counter({ risk: "safe_write" })];
  const both: Line = { use: [...calls("mail", { to: "ada" }).use!, ...calls("act", { to: "bob" }).use!] };
  const m = model(both, { say: "Fine." });
  const tools = { mail: mail.tools.act, ...act.tools };
  const { run, status } = await talk(crypto.randomUUID(), "Both", m, { tools });
  expect([status, act.ran]).toEqual(["waiting", []]);
  const yes = async () => {
    const op = (await readOperations(db, [run.id])).find((one) => one.status === "asked");
    await decide(db, "ada", { run: run.id, call: op!.callId, yes: true });
  };
  await yes();
  // Meanwhile it became a tool that has to ask, and nobody has said yes to it yet.
  const strict = counter({ risk: "confirm" });
  expect((await go(run.id, m, { tools: { ...tools, ...strict.tools } })).status).toBe("waiting");
  expect([mail.ran, strict.ran]).toEqual([[{ to: "ada" }], []]);
  await yes();
  expect((await go(run.id, m, { tools: { ...tools, ...strict.tools } })).status).toBe("done");
  expect(strict.ran).toEqual([{ to: "bob" }]);
});

test("the person sees everything that would happen, also what tries to hide", async () => {
  const { heard } = await wait({ risk: "confirm" }, crypto.randomUUID(), { to: "bob\u202e\u200b\nline two" });
  expect(heard.find((p) => p.type === "ask")).toMatchObject({ fields: [["to", "bob[U+202E][U+200B]\nline two"]] });
  // Signs that show nothing, and emptiness that pushes the rest out of sight. What people write stays as it is.
  const fields = { a: "x\u2800\u3164\u{e0041}", b: `ink${"\n".repeat(60)}and all files`, c: "10\u00a0000 Ft ❤️" };
  expect(askPart({ runId: "", callId: "", tool: "", input: fields, status: "", result: null })).toMatchObject({
    fields: [
      ["a", "x[U+2800][U+3164][U+E0041]"],
      ["b", "ink\n[59 empty lines]\nand all files"],
      ["c", fields.c],
    ],
  });
});

test("an answer that reads more than fits goes on from notes", async () => {
  const thread = crypto.randomUUID();
  const page = "The ink dries slowly on this paper. ".repeat(200);
  const read = tool({ about: "Reads", risk: "read", gives: [], input: z.object({}), run: () => Promise.resolve(page) });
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

test("a question that nobody answers in time is a no, and the work goes on without anybody", async () => {
  const { act, m, run, status } = await wait({ risk: "confirm" });
  expect(status).toBe("waiting");
  await expire(db);
  expect(await toDo(db)).toEqual([]);
  await db.update(operations).set({ expiresAt: sql`now() - interval '1 second'` });
  await expire(db);
  expect(await toDo(db)).toEqual([run.id]);
  expect((await go(run.id, m, act)).status).toBe("done");
  expect(act.ran).toHaveLength(0);
  expect(JSON.stringify(seen.at(-1)!.prompt)).toContain("Nobody answered in time");
});
