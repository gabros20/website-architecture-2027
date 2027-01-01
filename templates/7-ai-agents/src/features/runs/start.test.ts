import { afterAll, expect, spyOn, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import * as acting from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import type { Part } from "../chat/part.ts";
import { ask } from "../chat/store.server.ts";
import { notes, runs } from "../chat/tables.server.ts";
import { schedules } from "../schedules/tables.server.ts";

/** A model on your own machine, with a small window: it speaks the format of OpenAI and writes down what it got. */
const asked: { messages: { role: string; content: string }[]; tools?: { function: { name: string } }[] }[] = [];
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    asked.push((await request.json()) as (typeof asked)[number]);
    const last = asked.at(-1)!.messages.at(-1)!.content;
    const content = JSON.stringify(last).includes("only see your notes") ? "They ordered ink." : "Very well.";
    const pieces = [
      { choices: [{ index: 0, delta: { role: "assistant", content } }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
    ].map((piece) => `data: ${JSON.stringify({ id: "1", model: "small", ...piece })}\n\n`);
    return new Response(`${pieces.join("")}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  },
});
const before = { ...process.env };
Object.assign(process.env, { MODEL_URL: `${server.url.href}v1`, MODEL_NAME: "small", MODEL_WINDOW: "32000" });
afterAll(() => {
  process.env = before;
  return server.stop(true);
});

test("a long conversation gets notes after the answer, and the next question starts from them", async () => {
  const { goOn } = await import("./start.server.ts");
  const db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const threadId = crypto.randomUUID();
  async function talk(text: string) {
    const got = await ask(db, "ada", {
      id: crypto.randomUUID(),
      threadId,
      text,
      model: "own:small",
      instructions: "Be brief.",
    });
    if (typeof got === "string") throw new Error(got);
    const heard: Part[] = [];
    await goOn(db, got.run.id, (part) => heard.push(part));
    expect(heard.at(-1)).toEqual({ type: "end", status: "done" });
  }
  await talk(`Order 77-X, please. ${"The ink dries slowly on this paper. ".repeat(1_300)}`);
  expect(asked).toHaveLength(2);
  expect(await db.select().from(notes)).toHaveLength(1);
  await talk("What did I order?");
  const sent = JSON.stringify(asked[2]!.messages);
  for (const kept of ["They ordered ink.", "77-X", "What did I order?"]) expect(sent).toContain(kept);
  expect(sent).not.toContain("dries slowly on this paper. The ink");
  expect(asked[2]!.tools!.map((t) => t.function.name)).toContain("look_back");
});

test("whoever may not act any more gets no answer, and nothing is spent on it", async () => {
  const { goOn } = await import("./start.server.ts");
  const db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const question = { id: crypto.randomUUID(), threadId: crypto.randomUUID(), text: "How much ink is left?" };
  const got = await ask(db, "ada", { ...question, model: "own:small", instructions: "Be brief." });
  if (typeof got === "string") throw new Error(got);
  const [may, calls] = [spyOn(acting, "mayAct").mockResolvedValue(false), asked.length];
  await goOn(db, got.run.id);
  may.mockRestore();
  expect(asked).toHaveLength(calls);
  expect(await db.select().from(runs)).toMatchObject([{ status: "stopped" }]);
});

const call = (secret: string) =>
  new Request("http://localhost/api/runs", { headers: { authorization: `Bearer ${secret}` } });

test("the clock starts what is planned, and a mail says that the answer is there", async () => {
  const { answerClock } = await import("./start.server.ts");
  const log = spyOn(console, "info").mockImplementation(() => {});
  const db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const plan = { start: "2026-01-01", time: "08:00", repeat: "day", zone: "UTC", locale: "en" } as const;
  await db.insert(schedules).values({
    ...plan,
    userId: "ada",
    title: "Ink",
    question: "How much is left?",
    model: "own:small",
    mail: true,
    state: "on",
    next: new Date(),
  });
  expect((await answerClock(call("wrong"), () => Promise.resolve(db), "right")).status).toBe(401);
  expect(await db.select().from(runs)).toEqual([]);

  const working: Promise<unknown>[] = [];
  const request = Object.assign(call("right"), { waitUntil: (work: Promise<unknown>) => working.push(work) });
  expect(await (await answerClock(request, () => Promise.resolve(db), "right")).json()).toEqual({ working: 1 });
  await Promise.all(working);
  expect(await db.select().from(runs)).toMatchObject([{ status: "done" }]);
  expect(asked.at(-1)!.messages.at(-1)!.content).toEqual([
    { type: "text", text: "How much is left?" },
    { type: "text", text: expect.stringMatching(/^Asked on /) as string },
  ] as unknown as string);
  expect(log.mock.calls.join()).toContain("Done: Ink");
  log.mockRestore();
});
