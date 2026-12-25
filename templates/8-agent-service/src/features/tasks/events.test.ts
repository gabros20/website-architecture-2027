import { expect, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { runs } from "../../features/chat/tables.server.ts";
import { operations } from "../../features/runs/tables.server.ts";
import { forgetTasks } from "./store.server.ts";
import { groups } from "./tables.server.ts";
import { usage } from "../usage/tables.server.ts";
import { threads } from "../chat/tables.server.ts";
import { db, team, noted, ask, got, code, begin, until, listen, list, wordsIn } from "../../app.fake.ts";

test("whoever comes back with the number of the last event misses nothing and hears nothing twice", async () => {
  const { id } = await begin("Slowly count to three, and then on and on");
  const live = await listen(id);
  expect(wordsIn(live)).toBe((await until(id, "done")).result!);
  expect(live.at(-1)!.parts.at(-1)).toEqual({ type: "end", status: "done" });
  for (let i = 1; i < live.length; i++) expect(live[i]!.n).toBeGreaterThan(live[i - 1]!.n);
  for (const { n } of live.slice(0, -1)) expect(await listen(id, n)).toEqual(live.filter((e) => e.n > n));
  // Someone who knows everything still hears that it is over.
  expect((await listen(id, live.at(-1)!.n)).flatMap((e) => e.parts)).toEqual([{ type: "end", status: "done" }]);
});

test("more words for a task that is over are a new turn, and the numbers go on", async () => {
  const { id } = await begin("Hello");
  const before = await listen(id);
  const body = { id: crypto.randomUUID(), text: "And now?" };
  const say = () => ask("POST", `/v1/tasks/${id}/messages`, { body });
  expect((await Promise.all([say(), say(), say()])).map((a) => a.status)).toEqual([202, 202, 202]);
  const after = await listen(id, before.at(-1)!.n);
  expect(new Set(after.map((e) => e.turn))).toEqual(new Set([body.id]));
  expect(wordsIn(after)).toContain("And now?");
  expect((await until(id, "done")).result).toContain("And now?");
  expect(await db.select().from(runs)).toHaveLength(2);
  const other = ask("POST", `/v1/tasks/${id}/messages`, { body: { ...body, text: "Else" } });
  expect(await code(other)).toEqual([409, "other"]);
});

test("a listener stays while somebody else decides, and hears the rest", async () => {
  const { id } = await begin("Note: buy ink", { agent: "clerk" });
  const listening = listen(id);
  const { questions } = await until(id, "waiting");
  await Bun.sleep(400);
  await ask("POST", `/v1/tasks/${id}/answers`, { body: { call: questions[0]!.call, yes: false } });
  const ends = (await listening).flatMap((e) => e.parts).flatMap((p) => (p.type === "end" ? [p.status] : []));
  expect(ends).toEqual(["waiting", "done"]);
  expect(noted).toEqual([]);
});

test("stop ends a task that works and one that waits, and it can be started again with a message", async () => {
  const slow = await begin(`Slowly ${"on and ".repeat(60)}`);
  await Bun.sleep(300);
  await ask("POST", `/v1/tasks/${slow.id}/stop`);
  await until(slow.id, "stopped");
  const asks = await begin("Note: buy ink", { agent: "clerk" });
  await until(asks.id, "waiting");
  expect((await got(ask("POST", `/v1/tasks/${asks.id}/stop`))).body.state).toBe("stopped");
  expect((await listen(asks.id)).at(-1)!.parts.at(-1)).toEqual({ type: "end", status: "stopped" });
  await ask("POST", `/v1/tasks/${asks.id}/messages`, { body: { id: crypto.randomUUID(), text: "Hello again" } });
  expect((await until(asks.id, "done")).result).toContain("Hello again");
  expect(noted).toEqual([]);
});

test("a task that is deleted is gone, also while it works", async () => {
  const { id } = await begin(`Slowly ${"on and ".repeat(60)}`);
  await Bun.sleep(200);
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  expect((await ask("DELETE", `/v1/tasks/${id}`)).status).toBe(200);
  expect(await code(ask("GET", `/v1/tasks/${id}`))).toEqual([404, "missing"]);
  while (team.busy()) await Bun.sleep(50);
  quiet.mockRestore();
  expect(await db.select().from(operations)).toEqual([]);
});

test("a group has one budget, whoever starts its tasks and however many run at once", async () => {
  // Enough for one call at a time to be put aside, not for two.
  const group = { name: "research:1", dollars: 0.2 };
  const made = await Promise.all(Array.from({ length: 6 }, (_, i) => begin(`Slowly ${i}`, { group })));
  const states: string[] = [];
  for (const { id } of made) {
    const events = await listen(id);
    const end = events.at(-1)!.parts.at(-1)!;
    states.push(end.type === "end" ? end.status : "");
  }
  // The others wait, because most of what is put aside comes back.
  expect(new Set(states)).toEqual(new Set(["done"]));
  expect(await list("?group=research:1")).toHaveLength(6);
  // Another caller with a group of the same name has its own.
  const theirs = await begin("Hello", { group }, { as: "bot" });
  await until(theirs.id, "done", { as: "bot" });
});

test("a task says how many tokens it took, and why it ended without an answer", async () => {
  const { id } = await begin("Hello");
  const done = await until(id, "done");
  expect(done.tokens!.fresh + done.tokens!.cached + done.tokens!.written).toBeGreaterThan(0);
  expect(done.tokens!.output).toBeGreaterThan(0);
  expect(done.why).toBeUndefined();
  const poor = await begin("Hello", { dollars: 0.000001 });
  expect((await until(poor.id, "limit")).why).toBe(`task:${poor.id}`);
});

test("a server that dies leaves the task to the next one", async () => {
  const { id } = await begin("Slowly count to three");
  await Bun.sleep(150);
  // Half a minute without a sign of life.
  await db
    .update(runs)
    .set({ until: sql`now() - interval '1 second'`, lease: sql`${runs.lease} + 1` })
    .where(eq(runs.id, id));
  while (team.busy()) await Bun.sleep(20);
  team.poke();
  expect((await until(id, "done")).result).toContain("Slowly count to three");
});

test("a task in which nothing happened for long is forgotten, one that still waits isn't, and the books stay", async () => {
  await db.delete(usage);
  const rest = await begin("Hello", { group: { name: "g", dollars: 1 } });
  await until(rest.id, "done");
  const waits = await begin("note: buy ink", { agent: "clerk" });
  await until(waits.id, "waiting");
  const spent = (await db.select().from(usage)).length;
  expect(await forgetTasks(db, 30)).toBe(0);
  await db.update(threads).set({ updatedAt: sql`now() - interval '31 days'` });
  await db.update(groups).set({ createdAt: sql`now() - interval '31 days'` });
  const fresh = await begin("Hello again");
  await until(fresh.id, "done");
  expect(await forgetTasks(db, 30)).toBe(1);
  expect((await list()).toSorted()).toEqual([waits.id, fresh.id].toSorted());
  expect(await db.select().from(groups)).toEqual([]);
  expect((await db.select().from(usage)).length).toBeGreaterThan(spent);
});
