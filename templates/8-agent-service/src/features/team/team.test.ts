import { expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { ask, begin, db, list, listen, noted, team, until, wordsIn } from "../../app.fake.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { operations } from "../runs/tables.server.ts";
import type { Task } from "../tasks/task.ts";

const lead = (text: string, more: object = {}) => begin(text, { agent: "lead", ...more });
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
