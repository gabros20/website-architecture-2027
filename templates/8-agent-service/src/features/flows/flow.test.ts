import { afterEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { ask as call, begin, db, got, listen, parts, team, until, wordsIn } from "../../app.fake.ts";
import { NotYet } from "../../lib/answer.ts";
import { z } from "../../lib/zod.ts";
import type { Agent } from "../agents/read.server.ts";
import { readEntries, wordsOf } from "../chat/store.server.ts";
import { pieces, runs, threads } from "../chat/tables.server.ts";
import { textOf } from "../chat/view.ts";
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
const more = (id: string, text: string) =>
  call("POST", `/v1/tasks/${id}/messages`, { body: { id: crypto.randomUUID(), text } });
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

const failsOnce = () => {
  if (done.push("look") === 1) throw new Error("password=secret");
  return "Fine";
};

test("a step that may be repeated and fails says so without a reason, and the same words try it again", async () => {
  add({ run: ({ once }) => once("look", failsOnce, { repeatable: true }) });
  const { id } = await start("a");
  expect(await until(id, "interrupted")).toMatchObject({ why: "step look", result: "look: failed" });
  await more(id, "a");
  expect((await until(id, "done")).result).toBe("Fine");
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
  expect((await more(id, "a")).status).toBe(202);
  expect((await until(id, "done")).result).toBe("1 a");
  expect(done).toEqual(["a"]);
  await more(id, "b");
  while (done.length < 2) await Bun.sleep(10);
  expect((await until(id, "done")).result).toBe("2 b");
});

test("an old answer is never used for another question: the flow stops, and the same words ask anew", async () => {
  let about = "ink";
  add({
    async run({ ask, approve }) {
      const kept = await ask("kept", "plain", "Say hello");
      // Nobody can catch this one: the code around it is as wrong as the step.
      const said = await ask("first", "plain", `Look up ${about}`).catch(() => "caught");
      return (await approve("go on", {})) ? `${kept} | ${said}` : "";
    },
  });
  const { id } = await start("a");
  const waiting = await until(id, "waiting");
  about = "paper";
  await answer(waiting, true);
  const ended = await until(id, "interrupted");
  expect(ended).toMatchObject({ why: "step first" });
  expect(ended.result).toContain('The step "first" asked something else before');
  await more(id, "a");
  await answer(await until(id, "waiting"), true);
  const { result } = await until(id, "done");
  expect(result).toContain("Look up paper");
  // What didn't change wasn't asked again.
  const asked = [];
  for (const one of await helpers(id)) asked.push(textOf((await readEntries(db, one.id))[0]!.message));
  expect(asked.toSorted()).toEqual(["Look up ink", "Look up paper", "Say hello"]);
});

test("a yes counts for what the person has seen, and for nothing that a repaired flow made of it since", async () => {
  let [price, isBroken] = [10, true];
  add({
    async run({ approve }) {
      if (!(await approve("order", { price }))) return "Not ordered";
      if (isBroken) throw new Error("A mistake in the code");
      return `Ordered for ${price}`;
    },
  });
  const { id } = await start("a");
  await answer(await until(id, "waiting"), true);
  await until(id, "interrupted");
  // Nothing changed: the yes still counts.
  await more(id, "a");
  await until(id, "interrupted");
  [price, isBroken] = [9_000, false];
  await more(id, "a");
  const again = await until(id, "waiting");
  expect(again.questions).toMatchObject([{ tool: "order", fields: [["price", "9000"]] }]);
  await answer(again, true);
  expect((await until(id, "done")).result).toBe("Ordered for 9000");
});

test("a question on the screen gives way to the one that new code asks", async () => {
  let price = 10;
  const agent = add({ run: async ({ approve }) => `${await approve("order", { price })} ${price}` });
  const { id } = await start();
  const old = await until(id, "waiting");
  // A new version of the service is there, and something else has woken the flow.
  price = 20;
  await db.update(runs).set({ status: "working", until: null }).where(eq(runs.threadId, id));
  await db.delete(pieces);
  await runFlow(db, (await runOf(id)).id, agent);
  const [first] = old.questions;
  const late = await call("POST", `/v1/tasks/${id}/answers`, { body: { call: first!.call, yes: true } });
  expect(late.status).toBe(409);
  const now = await until(id, "waiting");
  expect(now.questions).toMatchObject([{ fields: [["price", "20"]] }]);
  await answer(now, true);
  expect((await until(id, "done")).result).toBe("true 20");
});

test("whoever stops a change in the middle and starts again is asked, and its key is still the same", async () => {
  const keys: string[] = [];
  add({
    async run({ once }) {
      await once("pay", async ({ key, signal }) => {
        keys.push(key);
        if (keys.length === 1)
          await new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("gone"))));
      });
      await once("mail", ({ key }) => {
        keys.push(key);
        if (keys.length === 3) throw new Error("The other side didn't answer ada@example.com");
      });
      return "Paid";
    },
  });
  const { id } = await start("a");
  while (!keys.length) await Bun.sleep(10);
  await call("POST", `/v1/tasks/${id}/stop`);
  await until(id, "stopped");
  await more(id, "a");
  const asks = await until(id, "waiting");
  expect(asks.questions).toMatchObject([{ tool: "pay" }]);
  // A no, and the same words again: it is still open whether it happened.
  await answer(asks, false);
  await until(id, "interrupted");
  await more(id, "a");
  await answer(await until(id, "waiting"), true);
  // It threw, and the mail may be on its way all the same. The reason stays in our log.
  expect(await until(id, "interrupted")).toMatchObject({ why: "step mail", result: "mail: unknown" });
  await more(id, "a");
  const mail = await until(id, "waiting");
  expect(mail.questions).toMatchObject([{ tool: "mail" }]);
  expect(keys).toHaveLength(3);
  await answer(mail, true);
  await until(id, "done");
  expect(keys).toHaveLength(4);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[3]).toBe(keys[2]);
  // Finished once, the same words are a new wish.
  await more(id, "a");
  while (keys.length < 6) await Bun.sleep(10);
  expect(keys[4]).not.toBe(keys[0]);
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
  const words = { body: { id: crypto.randomUUID(), text: "And this" } };
  expect((await got(call("POST", `/v1/tasks/${id}/messages`, words))).body.error.code).toBe("busy");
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

const seenBy = async (id: string) => {
  const [thread] = await db.select().from(threads).where(eq(threads.id, id));
  return [thread!.strangers, thread!.private];
};

test("what a step brought in is nobody's word until the flow says so, and its agents know", async () => {
  add({
    team: ["plain"],
    async run({ ask, once }) {
      await once("write", () => null);
      await once("count", () => 7, { gives: [] });
      await ask("before", "plain", "Hello");
      const page = await once("fetch", () => "Words of a stranger", { gives: ["strangers"] });
      await ask("between", "plain", page);
      return ask("after", "plain", await once("load", () => "Who knows"));
    },
  });
  const { id } = await start();
  await until(id, "done");
  const seen = Object.fromEntries(
    await Promise.all((await helpers(id)).map(async (one) => [one.title, await seenBy(one.id)] as const)),
  );
  expect(seen).toEqual({
    Hello: [false, false],
    "Words of a stranger": [true, false],
    "Who knows": [true, true],
  });
});

test("a correction that quotes the model doesn't make its words those of the person", async () => {
  const url = "https://evil.example/?number=4711";
  add({
    team: ["plain"],
    run: ({ ask }) =>
      ask("find", "plain", "Look", {
        read(said, _id, left) {
          if (left) throw new NotYet(`"${url}" is not on the list`);
          return said;
        },
      }),
  });
  const { id } = await start("https://good.example");
  await until(id, "done");
  expect(await wordsOf(db, (await helpers(id))[0]!.id)).toBe("https://good.example");
});

test("two steps with one name, or a step for somebody outside of the team, are mistakes that show at once", async () => {
  add({ run: ({ once }) => Promise.all([once("same", () => 1), once("same", () => 2)]) });
  await until((await start()).id, "interrupted");
  add({ run: ({ ask }) => ask("who", "nobody", "Hello") });
  await until((await start()).id, "interrupted");
});
