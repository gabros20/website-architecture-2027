// The recordings of the start page. They come from the real engine, so the page can't promise more than it does.
// After a change of the engine: RECORD=1 bun test src/features/demo/recording.test.ts
import { beforeAll, expect, test } from "bun:test";
import { isStepCount, streamText, tool as sdkTool, type ModelMessage } from "ai";
import { eq, sql } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import type { Model } from "../chat/model.ts";
import { ask } from "../chat/store.server.ts";
import { runs } from "../chat/tables.server.ts";
import { tool } from "../chat/tool.server.ts";
import { decide, readOperations, toDo } from "../runs/store.server.ts";
import { work } from "../runs/work.server.ts";
import { count, moments, recording, type Event, type Moment, type Recording } from "./recording.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

const question = "Order 500 sheets of blue paper if they cost less than 40 euros.";
const sheets = z.object({ sheets: z.number() });

/** One job, and a server that dies at one moment. The model looks at what it was sent, as a real one would. */
function stage(moment: Moment) {
  const events: Event[] = [];
  let dead = Promise.withResolvers<"dead">();
  let alive = moment !== "price" && moment !== "order";
  const model = scripted((request): Line => {
    events.push("model");
    const read = JSON.stringify(request.prompt);
    if (!read.includes("36 euros")) return { use: [{ name: "price", input: { sheets: 500 } }] };
    if (read.includes("may or may not have happened")) return { say: "I can't tell whether the order arrived." };
    if (!read.includes("Order 2048")) return { use: [{ name: "order", input: { sheets: 500 } }] };
    return { say: "Ordered for 36 euros." };
  });
  /** The shop has heard it already when the server dies. */
  const does = (event: "price" | "order", answer: string) => async () => {
    events.push(event);
    if (event === moment && !alive) {
      alive = true;
      events.push("dies");
      dead.resolve("dead");
      dead = Promise.withResolvers();
      await new Promise(() => {});
    }
    return answer;
  };
  return {
    events,
    model,
    dies: () => dead.promise,
    price: does("price", "36 euros"),
    order: does("order", "Order 2048"),
  };
}

async function ours(moment: Moment) {
  const { events, model, dies, price, order } = stage(moment);
  const tools = {
    price: tool({ about: "Looks up the price of paper", risk: "read", gives: [], input: sheets, run: price }),
    order: tool({ about: "Orders paper", risk: "confirm", input: sheets, run: order }),
  };
  const cost = { input: 0, cached: 0, written: 0, output: 0 };
  const paper: Model = { id: "scripted", name: "Script", model, price: cost, output: 100, window: 100_000 };
  const server = () => work(db, id, () => ({ model: paper, tools, limits: [{ key: "ada", most: 1, hours: 1 }] }));
  const asked = { threadId: crypto.randomUUID(), text: question, model: "scripted", instructions: "Be brief." };
  const got = await ask(db, "ada", { ...asked, id: crypto.randomUUID() });
  if (typeof got === "string") throw new Error(got);
  const { id } = got.run;

  /** Servers work until nobody has anything to do. When one is gone for half a minute, the next takes over. */
  async function untilQuiet() {
    const status = await Promise.race([server(), dies()]);
    if (status !== "dead") return status;
    await db
      .update(runs)
      .set({ until: sql`now() - interval '1 second'` })
      .where(eq(runs.id, id));
    expect(await toDo(db)).toEqual([id]);
    events.push("goesOn");
    return server();
  }
  expect(await untilQuiet()).toBe("waiting");
  events.push("asks");
  // No server holds an answer that waits, so there is nothing to take over.
  if (moment === "wait") events.push("dies");
  const open = (await readOperations(db, [id])).find((op) => op.status === "asked")!;
  await decide(db, "ada", { run: id, call: open.callId, yes: true });
  events.push("yes");
  expect(await untilQuiet()).toBe("done");
  if ((await readOperations(db, [id])).some((op) => op.status === "unknown")) events.push("unknown");
  events.push("done");
  return events;
}

/** The usual way: the AI SDK in one request, and the app keeps the messages whenever a request is over. */
async function loop(moment: Moment) {
  const { events, model, dies, price, order } = stage(moment);
  const tools = {
    price: sdkTool({ description: "Looks up the price of paper", inputSchema: sheets, execute: price }),
    order: sdkTool({ description: "Orders paper", inputSchema: sheets, execute: order }),
  };
  const messages: ModelMessage[] = [{ role: "user", content: question }];
  /** Gives the questions to the person, by their numbers. */
  async function request(): Promise<string[]> {
    const answer = streamText({
      model,
      tools,
      messages,
      toolApproval: { order: "user-approval" },
      stopWhen: isStepCount(10),
    });
    const over = async () => {
      await answer.consumeStream();
      return { more: await answer.responseMessages, content: await answer.content };
    };
    const result = await Promise.race([over(), dies()]);
    if (result === "dead") {
      events.push("again");
      return request();
    }
    messages.push(...result.more);
    return result.content.flatMap((part) => (part.type === "tool-approval-request" ? [part.approvalId] : []));
  }
  const [approvalId] = await request();
  events.push("asks");
  if (moment === "wait") events.push("dies");
  messages.push({
    role: "tool",
    content: [{ type: "tool-approval-response", approvalId: approvalId!, approved: true }],
  });
  events.push("yes");
  await request();
  events.push("done");
  return events;
}

test("the start page shows what really happens when a server dies", async () => {
  const now = {} as Recording;
  for (const moment of moments) now[moment] = { ours: await ours(moment), loop: await loop(moment) };
  if (process.env.RECORD) await Bun.write(`${import.meta.dir}/recording.json`, `${JSON.stringify(now)}\n`);
  else expect(now).toEqual(recording);
  expect(moments.map((moment) => count(now[moment].ours, "order"))).toEqual([1, 1, 1, 1]);
});
