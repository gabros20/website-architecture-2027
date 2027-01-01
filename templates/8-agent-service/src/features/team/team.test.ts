import { expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { all, ask, begin, code, db, got, keyOf, list, listen, noted, team, until, wordsIn } from "../../app.fake.ts";
import { changeKey, setKey } from "../callers/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { operations } from "../runs/tables.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { groups } from "../tasks/tables.server.ts";
import type { Task } from "../tasks/task.ts";
import { DOLLAR } from "../usage/cost.ts";
import { HELPERS, mayStart, startHelper } from "./store.server.ts";

const lead = (text: string, more: object = {}, how = {}) => begin(text, { agent: "lead", ...more }, how);
const helpers = async (id: string) =>
  ((await (await ask("GET", `/v1/tasks?parent=${id}`)).json()) as { tasks: Task[] }).tasks;

test("an agent asks two others at the same time and goes on with what they found", async () => {
  const { id } = await lead("Ask plain: slowly one. Ask plain: slowly two.");
  await until(id, "away");
  const both = await helpers(id);
  expect(both.map(({ parent, agent }) => [parent, agent])).toEqual([
    [id, "plain"],
    [id, "plain"],
  ]);
  const { result, dollars } = await until(id, "done");
  expect(result).toContain("slowly one");
  expect(result).toContain("slowly two");
  // What they cost is part of what it cost.
  const theirs = (await helpers(id)).reduce((sum, task) => sum + task.dollars.spent, 0);
  expect(dollars.spent).toBeGreaterThan(theirs);
  // One that listens hears it from the beginning to the end.
  expect(wordsIn(await listen(id))).toContain("slowly two");
});

test("a helper waits for a yes, and whoever looks at the task above sees the question", async () => {
  const { id } = await lead("Ask clerk: note: buy ink");
  let questions: Task["questions"] = [];
  for (let i = 0; i < 200 && !questions.length; i++) {
    await Bun.sleep(20);
    ({ questions } = await until(id, "away"));
  }
  expect(questions).toMatchObject([{ tool: "write_note", fields: [["note", "buy ink"]] }]);
  const { task, call } = questions[0]!;
  expect(task).not.toBe(id);
  await ask("POST", `/v1/tasks/${task}/answers`, { body: { call, yes: true } });
  await until(id, "done");
  expect(noted).toEqual(["buy ink"]);
});

test("a key for the agent at the top may answer its helper, and one for the helper alone may not", async () => {
  await setKey(db, "bot", keyOf("bot"), all, 5, { agents: ["lead"] });
  const { id } = await lead("Ask clerk: note: buy ink", {}, { as: "bot" });
  const first = async () => (await got(ask("GET", `/v1/tasks/${id}`, { as: "bot" }))).body as unknown as Task;
  while (!(await first()).questions.length) await Bun.sleep(20);
  const { task, call } = (await first()).questions[0]!;
  const yes = () => ask("POST", `/v1/tasks/${task}/answers`, { as: "bot", body: { call, yes: true } });
  await changeKey(db, "bot", { agents: ["clerk"] });
  expect(await code(yes())).toEqual([403, "notAllowed"]);
  await changeKey(db, "bot", { agents: ["lead"] });
  expect((await yes()).status).toBe(200);
  await until(id, "done", { as: "bot" });
  expect(noted).toEqual(["buy ink"]);
});

test("a question that nobody answers is a no after seven days, and the work goes on", async () => {
  const { id } = await lead("Ask clerk: note: buy ink");
  while (!(await list("?state=waiting")).length) await Bun.sleep(20);
  await db
    .update(operations)
    .set({ expiresAt: sql`now() - interval '1 second'` })
    .where(eq(operations.status, "asked"));
  team.poke();
  expect((await until(id, "done")).result).toContain("Nobody answered in time");
  expect(noted).toEqual([]);
});

test("stop ends the helpers too, and so does deleting", async () => {
  const { id } = await lead(`Ask plain: slowly ${"on and ".repeat(60)}`);
  await until(id, "away");
  await Bun.sleep(200);
  await ask("POST", `/v1/tasks/${id}/stop`);
  await until(id, "stopped");
  await until((await helpers(id))[0]!.id, "stopped");
  expect((await ask("DELETE", `/v1/tasks/${id}`)).status).toBe(200);
  expect(await list()).toEqual([]);
});

test("helpers share the money of the one above, whatever their own agents may spend", async () => {
  // Enough to put one long answer aside, not two at the same time: then one waits for the other.
  const { id } = await lead("Ask plain: slowly one. Ask plain: slowly two.", { dollars: 0.2 });
  const enough = await until(id, "done");
  expect(enough.result).toMatch(/You wrote: slowly one.*You wrote: slowly two/s);
  expect(enough.dollars.spent).toBeLessThanOrEqual(0.2);
});

test("one that ends early says so instead of leaving the one above waiting", async () => {
  const { id } = await lead("Ask poor: hello");
  expect((await until(id, "done")).result).toContain("ended early");
});

const seen = async (of: string) => (await db.select().from(threads).where(eq(threads.id, of)))[0]!.strangers;
test("what a conversation has read goes along to a helper, and comes back", async () => {
  const { id } = await lead("Ask stranger: note: read");
  await until(id, "done");
  expect(await seen((await helpers(id))[0]!.id)).toBe(true);
  expect(await seen(id)).toBe(true);
  // From now on every helper begins with it.
  await ask("POST", `/v1/tasks/${id}/messages`, { body: { id: crypto.randomUUID(), text: "Ask plain: hello" } });
  await until(id, "done");
  while ((await helpers(id)).length < 2) await Bun.sleep(20);
  expect(await seen((await helpers(id))[0]!.id)).toBe(true);
});

test("a server that dies between two helpers starts none of them twice", async () => {
  const { id } = await lead("Ask plain: slowly one. Ask plain: slowly two.");
  await until(id, "away");
  // As if it had died before it wrote down that it waits.
  await db.update(runs).set({ status: "working", until: null }).where(eq(runs.id, id));
  team.poke();
  await until(id, "done");
  expect(await helpers(id)).toHaveLength(2);
});

const group = (dollars: number) => ({ agent: "plain", group: { name: "one", dollars } });
test("after a stop nobody new begins, and a group that was started again with more goes on with more", async () => {
  const { id } = await lead(`Ask plain: slowly ${"on and ".repeat(60)}`);
  await until(id, "away");
  const [run] = await db.select().from(runs).where(eq(runs.threadId, id));
  await db.update(runs).set({ stop: true }).where(eq(runs.id, run!.id));
  const plain = { name: "plain", version: "1", tools: [], steps: 1, instructions: "", dollars: 1 } as unknown as Agent;
  const { userId } = run!;
  const signal = new AbortController().signal;
  await startHelper({ db, userId, threadId: id, key: `${run!.id}:late`, signal }, plain, "Too late");
  expect(await helpers(id)).toHaveLength(1);

  const same = crypto.randomUUID();
  await begin("Hello", { id: same, ...group(1) });
  await begin("Hello", { id: same, ...group(3) });
  await begin("Hello", { id: same, ...group(2) });
  const [row] = await db.select().from(groups).where(eq(groups.name, "one"));
  expect(row!.most).toBe(3 * DOLLAR);
});

test("the last helper that a call may start is still its own after a crash", async () => {
  const { id } = await lead(`Ask plain: slowly ${"on and ".repeat(60)}`);
  await until(id, "away");
  const [run] = await db.select().from(runs).where(eq(runs.threadId, id));
  const plain = { name: "plain", version: "1", tools: [], steps: 1, instructions: "", dollars: 1 } as unknown as Agent;
  const { signal } = new AbortController();
  const call = (n: number) => ({ db, userId: run!.userId, threadId: id, key: `${run!.id}:${n}`, signal });
  for (let n = 1; n < HELPERS; n++) await startHelper(call(n), plain, "Hello");
  expect([await mayStart(call(HELPERS - 1)), await mayStart(call(HELPERS))]).toEqual([true, false]);
}, 20_000);

test("whoever waits for a helper that somebody removes goes on without it", async () => {
  const { id } = await lead(`Ask plain: slowly ${"on and ".repeat(60)}`);
  await until(id, "away");
  const [helper] = await helpers(id);
  await ask("DELETE", `/v1/tasks/${helper!.id}`);
  team.poke();
  expect((await until(id, "done")).result).toContain("removed");
});
