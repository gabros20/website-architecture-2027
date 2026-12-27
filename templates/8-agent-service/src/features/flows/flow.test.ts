import { afterEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { ask as call, begin, db, got, listen, parts, team, until, wordsIn } from "../../app.fake.ts";
import { NotYet } from "../../lib/answer.ts";
import { z } from "../../lib/zod.ts";
import type { Agent } from "../agents/read.server.ts";
import { runs } from "../chat/tables.server.ts";
import { operations } from "../runs/tables.server.ts";
import type { Task } from "../tasks/task.ts";
import { askAgent } from "../team/ask.server.ts";
import { flow, StepFailed, type Flow } from "./flow.ts";
import { runFlow } from "./run.server.ts";

/** What code in a step has done. */
let done: string[] = [];
afterEach(() => {
  done = [];
  parts.agents.delete("flow");
});

/** The service gets a flow with this name, whose team are all agents there are. */
function add(its: Partial<Flow> & Pick<Flow, "run">): Agent {
  const members = [...parts.agents.values()];
  const agent: Agent = {
    name: "flow",
    about: "Does it step by step",
    version: "1",
    dollars: 1,
    steps: 0,
    tools: [],
    team: members.map(({ name }) => name),
    has: {},
    instructions: "",
    members,
    flow: { about: "Does it step by step", ...its },
  };
  parts.agents.set("flow", agent);
  return agent;
}
const start = (text = "ink", more: object = {}) => begin(text, { agent: "flow", ...more });
const helpers = async (id: string) =>
  ((await (await call("GET", `/v1/tasks?parent=${id}`)).json()) as { tasks: Task[] }).tasks;
const answer = async ({ questions }: Task, yes: boolean) => {
  const [{ task, call: which } = { task: "", call: "" }] = questions;
  expect((await call("POST", `/v1/tasks/${task}/answers`, { body: { call: which, yes } })).status).toBe(200);
};
const runOf = async (id: string) => (await db.select().from(runs).where(eq(runs.threadId, id)))[0]!;
/** As if the server of this task had died a while ago. */
const die = (id: string) =>
  db
    .update(runs)
    .set({ until: sql`now() - interval '1 second'` })
    .where(eq(runs.threadId, id));

const chain = flow({
  about: "Two look something up, a person agrees, and then it happens",
  team: ["plain"],
  async run({ input, ask, approve, once }) {
    const [a, b] = await Promise.all([
      ask("first", "plain", `slowly one ${input}`),
      ask("second", "plain", `two ${input}`),
    ]);
    if (!(await approve("publish", { title: input, text: `${a} and ${b}` }))) return "Not published";
    const at = await once("write", ({ key }) => {
      done.push(key);
      return { page: 7, when: new Date(0) };
    });
    return `On page ${at.page}, ${typeof at.when}`;
  },
});

test("a flow asks two agents at the same time, then a person, and changes something once", async () => {
  add(chain);
  const { id } = await start();
  const waiting = await until(id, "waiting");
  expect(waiting.questions).toMatchObject([
    {
      task: id,
      tool: "publish",
      fields: [
        ["title", "ink"],
        ["text", expect.stringMatching(/one ink.* and .*two ink/s)],
      ],
    },
  ]);
  expect((await runOf(id)).until).toBeNull();
  expect((await helpers(id)).map((task) => [task.agent, task.parent, task.state])).toEqual([
    ["plain", id, "done"],
    ["plain", id, "done"],
  ]);
  expect(done).toEqual([]);
  await answer(waiting, true);
  const { result, dollars } = await until(id, "done");
  // A date is a text the next time, so it is one the first time as well.
  expect(result).toBe("On page 7, string");
  expect(done).toEqual([expect.stringContaining("step:once:write") as string]);
  expect(dollars.spent).toBeGreaterThan(0);
  const events = await listen(id);
  expect(wordsIn(events)).toContain("On page 7");
  const steps = events.flatMap((e) => e.parts).flatMap((p) => (p.type === "all" ? p.parts : [p]));
  expect(steps).toContainEqual({ type: "tool", id: "step:once:write", name: "write", about: "" });
  expect(steps).toContainEqual({ type: "result", id: "step:once:write", ok: true });
});

test("a no is an answer that the code gets", async () => {
  add(chain);
  const { id } = await start();
  await answer(await until(id, "waiting"), false);
  expect((await until(id, "done")).result).toBe("Not published");
  expect(done).toEqual([]);
});

test("an answer that isn't good enough goes back with the reason, and the flow hears when it never is", async () => {
  add({
    async run({ ask }) {
      const good = await ask("good", "plain", "Say it", {
        read(said) {
          if (!said.includes("Not yet")) throw new NotYet("say it again");
          return { said };
        },
      });
      const bad = await ask("bad", "plain", "Say it", {
        read() {
          throw new NotYet("still wrong");
        },
      }).catch((error: unknown) => (error instanceof StepFailed ? error.state : ""));
      await ask("after", "plain", "Something else");
      return `${good.said} | ${bad}`;
    },
  });
  const { id } = await start();
  expect((await until(id, "done")).result).toMatch(/Not yet: say it again.* \| not good enough: still wrong$/s);
  expect(await helpers(id)).toHaveLength(3);
});

test("when the money of an agent is gone, the flow says so, and nobody goes on spending", async () => {
  add({
    run: ({ ask }) =>
      Promise.all([ask("poor", "poor", "Hello"), ask("long", "plain", `slowly ${"on and ".repeat(200)}`)]),
  });
  const { id } = await start();
  expect(await until(id, "limit")).toMatchObject({
    why: "step poor",
    result: expect.stringContaining("poor: limit") as string,
  });
  for (const helper of await helpers(id))
    expect(["limit", "stopped"]).toContain(
      (await until(helper.id, helper.agent === "poor" ? "limit" : "stopped")).state,
    );
});

const slow = (repeatable: boolean) =>
  add({
    async run({ once }) {
      await once("before", () => void done.push("before"));
      await once(
        "pay",
        async ({ signal }) => {
          done.push("pay");
          if (done.filter((one) => one === "pay").length === 1)
            await new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("gone"))));
        },
        { repeatable },
      );
      return "Paid";
    },
  });
const second = async (agent: Agent) => {
  const { id } = await start();
  while (!done.includes("pay")) await Bun.sleep(10);
  await die(id);
  await runFlow(db, (await runOf(id)).id, agent);
  return id;
};

test("a server that dies in the middle of a change: a person decides whether it happens again", async () => {
  const id = await second(slow(false));
  const task = await until(id, "waiting");
  expect(task.questions).toMatchObject([
    { tool: "pay", fields: [["why", expect.stringContaining("may have happened") as string]] },
  ]);
  expect(done).toEqual(["before", "pay"]);
  await answer(task, true);
  expect((await until(id, "done")).result).toBe("Paid");
  expect(done).toEqual(["before", "pay", "pay"]);
});

test("a no to that ends the flow, because nobody knows what is true", async () => {
  const id = await second(slow(false));
  await answer(await until(id, "waiting"), false);
  expect(await until(id, "interrupted")).toMatchObject({ why: "step pay", result: "pay: unknown" });
  expect(done).toEqual(["before", "pay"]);
});

test("a change that may be repeated happens again without a question", async () => {
  const id = await second(slow(true));
  expect((await until(id, "done")).result).toBe("Paid");
  expect(done).toEqual(["before", "pay", "pay"]);
});

test("a flow sleeps without a server, and wakes up", async () => {
  add({
    async run({ sleep, once }) {
      const began = await once("began", () => Date.now());
      await sleep("a while", 0.6);
      return String(Date.now() - began);
    },
  });
  const { id } = await start();
  await until(id, "away");
  expect((await runOf(id)).until).toBeNull();
  const { result } = await until(id, "done");
  expect(Number(result)).toBeGreaterThanOrEqual(600);
});

test("the same words after a mistake go on where it broke off, and other words begin anew", async () => {
  let isBroken = true;
  add({
    async run({ input, once }) {
      const first = await once("first", () => done.push(String(input)));
      if (isBroken) throw new Error("A mistake in the code");
      return `${first} ${String(input)}`;
    },
  });
  const { id } = await start("a");
  expect(await until(id, "interrupted")).toMatchObject({ why: "error" });
  isBroken = false;
  const more = (text: string) => call("POST", `/v1/tasks/${id}/messages`, { body: { id: crypto.randomUUID(), text } });
  expect((await more("a")).status).toBe(202);
  expect((await until(id, "done")).result).toBe("1 a");
  expect(done).toEqual(["a"]);
  await more("b");
  while (done.length < 2) await Bun.sleep(10);
  expect((await until(id, "done")).result).toBe("2 b");
});

test("what goes in is checked before anything begins, and everybody can see what it needs", async () => {
  add({ input: z.object({ pages: z.int() }), run: ({ input }) => Promise.resolve(input) });
  const body = { id: crypto.randomUUID(), agent: "flow", text: "three pages" };
  const wrong = await got(call("POST", "/v1/tasks", { body }));
  expect(wrong.status).toBe(400);
  expect(wrong.body.error.message).toContain('"pages":{"type":"integer"');
  const { id } = await start('{"pages": 3}');
  expect((await until(id, "done")).result).toBe('{"pages":3}');
  const { agents } = (await (await call("GET", "/v1/agents")).json()) as {
    agents: { name: string; input?: unknown }[];
  };
  expect(agents.find(({ name }) => name === "flow")).toMatchObject({ steps: 0, input: { required: ["pages"] } });
});

test("an agent can ask a flow like any other", async () => {
  const agent = add({ run: ({ input }) => Promise.resolve(`Counted ${String(input)}`) });
  const lead = parts.agents.get("lead")!;
  parts.agents.set("lead", { ...lead, has: { ask_agent: askAgent([agent]) }, team: ["flow"] });
  const { id } = await begin("Ask flow: pages", { agent: "lead" });
  expect((await until(id, "done")).result).toContain("Counted pages");
  parts.agents.set("lead", lead);
});

test("stop ends it while it works, while it waits, and with everybody it asked", async () => {
  slow(false);
  const { id } = await start();
  while (!done.includes("pay")) await Bun.sleep(10);
  await call("POST", `/v1/tasks/${id}/stop`);
  await until(id, "stopped");
  const ops = await db
    .select()
    .from(operations)
    .where(eq(operations.runId, (await runOf(id)).id));
  expect(ops.map((op) => op.status).toSorted()).toEqual(["done", "unknown"]);

  add({ run: ({ ask }) => ask("long", "plain", `slowly ${"on and ".repeat(200)}`) });
  const { id: other } = await start();
  await until(other, "away");
  await call("POST", `/v1/tasks/${other}/stop`);
  await until(other, "stopped");
  for (const helper of await helpers(other)) await until(helper.id, "stopped");
});

test("words while it works are refused, and a server that has to stop gives it back at once", async () => {
  const agent = add({
    async run({ once, ask }) {
      await once("short", () => (done.push("short"), Bun.sleep(300)), { repeatable: true });
      return ask("next", "plain", "Hello");
    },
  });
  const { id } = await start();
  const more = { body: { id: crypto.randomUUID(), text: "And this" } };
  expect((await got(call("POST", `/v1/tasks/${id}/messages`, more))).body.error.code).toBe("busy");
  expect((await until(id, "done")).result).toContain("Hello");

  const { id: next } = await start();
  while (done.length < 2) await Bun.sleep(10);
  await die(next);
  const leave = new AbortController();
  const work = runFlow(db, (await runOf(next)).id, agent, leave.signal);
  await Bun.sleep(50);
  leave.abort();
  expect(await work).toBe("working");
  expect(await runOf(next)).toMatchObject({ status: "working", until: null });
  team.poke();
  await until(next, "done");
});

test("two steps with one name, or a step for somebody outside of the team, are mistakes that show at once", async () => {
  add({ run: ({ once }) => Promise.all([once("same", () => 1), once("same", () => 2)]) });
  await until((await start()).id, "interrupted");
  add({ run: ({ ask }) => ask("who", "nobody", "Hello") });
  await until((await start()).id, "interrupted");
});
