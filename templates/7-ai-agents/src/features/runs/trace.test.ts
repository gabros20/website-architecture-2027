import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import type { Model } from "../chat/model.ts";
import { ask } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { plans, tasks } from "../team/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { decide } from "./store.server.ts";
import { operations } from "./tables.server.ts";
import { listRuns, readTrace, sendTraces } from "./trace.server.ts";
import { timeline } from "./trace.ts";
import { work } from "./work.server.ts";

let [db, server]: [Db, Bun.Server<undefined>] = [undefined!, undefined!];
let got: string[] = [];
let answer = 200;
beforeAll(async () => {
  db = await openPglite("memory");
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      got.push(await request.text());
      return new Response("{}", { status: answer });
    },
  });
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT = server.url.origin;
});
afterAll(async () => {
  delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  await server.stop(true);
});
beforeEach(async () => {
  [got, answer] = [[], 200];
  await db.delete(user);
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});

const tools: Record<string, Tool> = {
  read_file: tool({
    about: "Reads",
    risk: "read",
    gives: [],
    input: z.object({ what: z.string() }),
    run: async ({ what }) => {
      await Bun.sleep(30);
      return `vermilion ${what}`;
    },
  }),
  mail_me: tool({ about: "", risk: "confirm", input: z.object({}), run: () => Promise.resolve("vermilion sent") }),
};
const limits = [{ key: "ada", most: 100 * DOLLAR }];

async function start(text: string, threadId: string = crypto.randomUUID()) {
  const question = { id: crypto.randomUUID(), threadId, text, model: "m", instructions: "vermilion rules" };
  const asked = await ask(db, "ada", question);
  if (typeof asked === "string") throw new Error(asked);
  return asked.run.id;
}
function go(id: string, ...lines: Line[]) {
  let turn = 0;
  const script = scripted(() => lines[turn++] ?? { say: "vermilion, the end" });
  const price = { input: 1, cached: 1, written: 1, output: 1 };
  const model: Model = { id: "m", name: "M", model: script, price, output: 100, window: 100_000 };
  return work(db, id, () => ({ model, limits, tools }));
}
const inAMinute = (minutes = 2) => new Date(Date.now() + minutes * 60_000);

const at = (from: number, to: number) => ({ start: new Date(from), end: new Date(to) });
test("time in which nothing happened is left out, and steps side by side share their place", () => {
  const night = 8 * 3_600_000;
  expect(timeline([at(0, 100), at(100, 200), at(120, 160), at(night, night + 200)])).toEqual({
    worked: 400,
    places: [
      { from: 0, to: 0.25 },
      { from: 0.25, to: 0.5 },
      { from: 0.3, to: 0.4 },
      { from: 0.5, to: 1 },
    ],
  });
  expect(timeline([])).toEqual({ worked: 0, places: [] });
  // Clocks of two servers can disagree.
  expect(timeline([at(50, 40)])).toEqual({ worked: 0, places: [{ from: 0, to: 0 }] });
});

test("an answer shows each call with its time and its cost, and only to its person", async () => {
  const id = await start("vermilion?");
  expect(await go(id, { use: [{ name: "read_file", input: { what: "ink" } }] })).toBe("done");
  const trace = (await readTrace(db, "ada", id))!;
  expect(trace).toMatchObject({ status: "done", title: "vermilion?" });
  expect(trace.steps.map((step) => step.kind)).toEqual(["model", "tool", "model"]);
  const [first, used] = trace.steps;
  expect(first).toMatchObject({ kind: "model", model: "m", task: null, failed: false });
  expect(first!.kind === "model" && first!.cost > 0 && first!.first !== null).toBe(true);
  expect(used).toMatchObject({ kind: "tool", tool: "read_file", about: "ink", status: "done", failed: false });
  expect(used!.end.getTime() - used!.start.getTime()).toBeGreaterThanOrEqual(25);

  expect(await readTrace(db, "bob", id)).toBeUndefined();
  expect(await listRuns(db, "bob")).toEqual([]);
  const cost = trace.steps.reduce((sum, step) => sum + (step.kind === "model" ? step.cost : 0), 0);
  expect(await listRuns(db, "ada")).toMatchObject([{ id, steps: 2, cost, status: "done" }]);
});

test("a slow model shows how long it took", async () => {
  const id = await start("Slowly");
  await go(id, { say: "one two three four", slow: 30 });
  const [step] = (await readTrace(db, "ada", id))!.steps;
  expect(step!.end.getTime() - step!.start.getTime()).toBeGreaterThanOrEqual(60);
});

test("a model that is down is in the trace, and costs nothing", async () => {
  const id = await start("Hello");
  const log = spyOn(console, "error").mockImplementation(() => {});
  expect(await go(id, ...Array.from({ length: 6 }, (): Line => ({ down: true })))).toBe("modelDown");
  log.mockRestore();
  // Every try is there.
  const { steps } = (await readTrace(db, "ada", id))!;
  expect(steps).toHaveLength(6);
  for (const step of steps) expect(step).toMatchObject({ kind: "model", failed: true, cost: 0, first: null });
});

test("the time that somebody took to say yes is not the time of the tool", async () => {
  const id = await start("Mail me");
  const wants = { use: [{ name: "mail_me", input: {}, id: "c1" }] };
  expect(await go(id, wants)).toBe("waiting");
  expect((await db.select().from(runs))[0]!.endedAt).toBeNull();
  await Bun.sleep(300);
  await decide(db, "ada", { run: id, call: (await readTrace(db, "ada", id))!.steps[1]!.id, yes: true });
  expect(await go(id)).toBe("done");
  const { steps } = (await readTrace(db, "ada", id))!;
  expect(steps[1]!.end.getTime() - steps[1]!.start.getTime()).toBeLessThan(250);
  expect((await db.select().from(runs))[0]!.endedAt).not.toBeNull();
});

test("what helpers cost counts for the answer that sent them, and they have no line of their own", async () => {
  const id = await start("Ask the team");
  await go(id);
  const helper = await start("Red ink");
  await go(helper);
  const own = (await listRuns(db, "ada")).map((run) => run.cost);
  const [above] = await db.select().from(runs).where(eq(runs.id, id));
  const [below] = await db.select().from(runs).where(eq(runs.id, helper));
  await db.update(threads).set({ from: above!.threadId, helper: "" }).where(eq(threads.id, below!.threadId));
  const [plan] = await db
    .insert(plans)
    .values({ userId: "ada", title: "x", state: "over", runId: id, call: `${id}:c1`, model: "m" })
    .returning();
  await db.insert(tasks).values({ planId: plan!.id, place: 1, title: "Red", text: "x", after: [], runId: helper });
  expect(await listRuns(db, "ada")).toMatchObject([{ id, cost: own[0]! + own[1]! }]);
  // The page of the answer names the same price.
  const expiresAt = new Date();
  await db
    .insert(operations)
    .values({ runId: id, callId: "c1", tool: "ask_team", input: {}, status: "done", expiresAt });
  const asked = (await readTrace(db, "ada", id))!.steps.find((step) => step.kind === "tool");
  expect(asked).toMatchObject({ helpers: [{ title: "Red", run: helper, cost: own[0] }] });

  await sendTraces(db, inAMinute());
  const traces = got.map((text) => /"traceId":"(\w+)"/.exec(text)![1]);
  expect(traces).toEqual([id.replaceAll("-", ""), id.replaceAll("-", "")]);
  expect(got.filter((text) => text.includes("parentSpanId"))).toHaveLength(2);
});

test("every answer that is over is sent once, without a word that anybody said", async () => {
  const id = await start("vermilion?");
  await go(id, {
    use: [
      { name: "read_file", input: { what: "vermilion" } },
      { name: "vermilion", input: {} },
    ],
  });
  // Another one still waits for its person.
  await go(await start("Mail me"), { use: [{ name: "mail_me", input: {} }] });
  await sendTraces(db);
  expect(got).toEqual([]);

  await go(await start("vermilion again"));
  answer = 500;
  const log = spyOn(console, "error").mockImplementation(() => {});
  await sendTraces(db, inAMinute(2));
  log.mockRestore();
  answer = 200;
  // It was away: after the first try it gets a minute of peace.
  await sendTraces(db, inAMinute(2.5));
  expect(got).toHaveLength(1);
  got = [];
  await Promise.all([sendTraces(db, inAMinute(4)), sendTraces(db, inAMinute(4)), sendTraces(db, inAMinute(4))]);
  expect(got).toHaveLength(2);
  expect(got.join("")).toContain("execute_tool read_file");
  expect(got.join("")).not.toContain("vermilion");
  await sendTraces(db, inAMinute(6));
  expect(got).toHaveLength(2);
});

test("what ended long ago isn't sent when somebody connects a service", async () => {
  await go(await start("Hello"));
  await sendTraces(db, inAMinute(90));
  expect(got).toEqual([]);
});
