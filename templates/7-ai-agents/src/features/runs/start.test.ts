import { afterAll, expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import type { Part } from "../chat/part.ts";
import { ask } from "../chat/store.server.ts";
import { notes } from "../chat/tables.server.ts";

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
