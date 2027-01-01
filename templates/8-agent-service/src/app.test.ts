import { expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { routes, whileAllowed } from "./app.ts";
import { changeKey, setKey, takeKey } from "./features/callers/store.server.ts";
import { runs, threads } from "./features/chat/tables.server.ts";
import { groupKey } from "./features/usage/limits.ts";

import type { Task } from "./features/tasks/task.ts";
import { db, parts, noted, keyOf, all, ask, got, code, begin, until, list } from "./app.fake.ts";
import { realtime } from "./server/line.server.ts";

test("the addresses are the ones in the document", async () => {
  const page = Bun.file("../../docs/agent-architecture.md");
  // In a project made from the template there is no such page.
  if (!(await page.exists())) return;
  const table = /## 3\.[^]*?## 4\./.exec(await page.text())![0];
  const written = [...table.matchAll(/`(GET|POST|DELETE) (\/v1[^`?]*)`/g)].map((m) => `${m[1]} ${m[2]}`);
  expect(routes.map(([method, path]) => `${method} ${path}`).toSorted()).toEqual(written.toSorted());
});

test("a task goes from the question to the result, with what it cost", async () => {
  const task = await begin("Hello");
  expect(task).toMatchObject({ agent: "plain", state: "working", title: "Hello", questions: [] });
  const done = await until(task.id, "done");
  expect(done.result).toContain("You wrote: Hello");
  expect(done.dollars.spent).toBeGreaterThan(0);
  expect(done.dollars.most).toBe(1);
});

test("without a key, with a wrong one or one that was taken away nobody gets in", async () => {
  expect(await code(ask("GET", "/v1/tasks", { as: "" }))).toEqual([401, "noKey"]);
  expect(await code(ask("GET", "/v1/tasks", { as: "nobody" }))).toEqual([401, "noKey"]);
  expect((await ask("GET", "/v1/tasks", { as: "bot" })).status).toBe(200);
  await takeKey(db, "bot");
  expect(await code(ask("GET", "/v1/tasks", { as: "bot" }))).toEqual([401, "noKey"]);
  expect((await ask("GET", "/health", { as: "" })).status).toBe(200);
});

test("a key does what it may and nothing else, at every address", async () => {
  await setKey(db, "none", keyOf("none"), [], 5);
  const { id } = await begin("Hello");
  for (const [method, path, right] of routes) {
    const { body } = await got(
      ask(method, path.replace(":id", id), { as: "none", body: method === "POST" ? {} : undefined }),
    );
    expect(body.error.message).toContain(`"${right}"`);
  }
});

test("a key that may not read gets the state of a task and nothing of what is in it", async () => {
  const { id } = await begin("Hello");
  await until(id, "done");
  for (const right of ["work", "answer"] as const) {
    await setKey(db, "web", keyOf("web"), [right], 5);
    expect(await code(ask("GET", `/v1/tasks/${id}`))).toEqual([403, "notAllowed"]);
  }
  await setKey(db, "web", keyOf("web"), ["work"], 5);
  const told = await got(ask("POST", `/v1/tasks/${id}/stop`));
  expect(told).toEqual({ status: 200, body: { id, state: "done" } as never });
  const body = { id: crypto.randomUUID(), agent: "plain", text: "More" };
  expect(await (await ask("POST", "/v1/tasks", { body })).json()).toEqual({ id: body.id, state: "working" });
  await setKey(db, "web", keyOf("web"), all, 5);
});

const strangers = async (id: string) => (await db.select().from(threads).where(eq(threads.id, id)))[0]!.strangers;
test("whoever passes on the words of somebody else says so, and the task knows", async () => {
  const { id } = await begin("Hello");
  await until(id, "done");
  expect(await strangers(id)).toBe(false);
  const body = { id: crypto.randomUUID(), text: "Dear Sir or Madam", by: "stranger" };
  expect((await ask("POST", `/v1/tasks/${id}/messages`, { body })).status).toBe(202);
  expect(await strangers(id)).toBe(true);
  expect(await strangers((await begin("Dear Sir or Madam", { by: "stranger" })).id)).toBe(true);
  expect(await code(ask("POST", `/v1/tasks/${id}/messages`, { body: { ...body, by: "person" } }))).toEqual([
    400,
    "wrong",
  ]);
});

test("two budgets are never the same by accident", async () => {
  await expect(setKey(db, "everybody", keyOf("everybody"), all, 5)).rejects.toThrow("everybody");
  const pairs = [
    ["client/a:b", "c"],
    ["client/a", "b:c"],
    ["client/a", "b"],
    ["client/a:b:c", "d"],
  ] as const;
  expect(new Set(pairs.map(([owner, group]) => groupKey(owner, group))).size).toBe(pairs.length);
});

test("a yes needs a right of its own, which the key of an agent doesn't have", async () => {
  const { id } = await begin("Note: buy ink", { agent: "clerk" }, { as: "bot" });
  const { questions } = await until(id, "waiting", { as: "bot" });
  const body = { call: questions[0]!.call, yes: true };
  expect(await code(ask("POST", `/v1/tasks/${id}/answers`, { as: "bot", body }))).toEqual([403, "notAllowed"]);
  expect(noted).toEqual([]);
});

test("the tasks of others don't exist: another key, and another person of the same key", async () => {
  const mine = await begin("Mine", {}, { person: "ada" });
  await until(mine.id, "done", { person: "ada" });
  const none = { sound: 0, text: 0, cachedSound: 0, cachedText: 0 };
  parts.line = realtime({ url: "http://localhost:1", model: "voice", price: { heard: none, said: none, written: 0 } });
  for (const other of [{ as: "bot" }, { person: "bob" }, {}]) {
    for (const [method, path] of routes.filter(([, p]) => p.includes(":id"))) {
      // Hanging up says the same for every id: nobody is on the line any more.
      if (method === "DELETE" && path.endsWith("call")) continue;
      const body = path.endsWith("messages")
        ? { id: crypto.randomUUID(), text: "Hi" }
        : path.endsWith("answers")
          ? { call: "1", yes: true }
          : path.endsWith("call")
            ? { sdp: "an offer" }
            : path.endsWith("screen") && method === "POST"
              ? {}
              : undefined;
      const as = (path.endsWith("answers") || (path.endsWith("screen") && method === "POST")) && other.as ? {} : other;
      expect([path, await code(ask(method, path.replace(":id", mine.id), { ...as, body }))]).toEqual([
        path,
        [404, "missing"],
      ]);
    }
    expect((await (await ask("GET", "/v1/tasks", other)).json()) as object).toEqual({ tasks: [] });
  }
  delete parts.line;
  expect(await code(ask("GET", "/v1/tasks", { as: "bot", person: "ada" }))).toEqual([403, "notAllowed"]);
  expect(await code(ask("GET", "/v1/tasks", { person: "../bot" }))).toEqual([400, "wrong"]);
});

test("the same task ten times at once is one task, and the same id for something else is a mistake", async () => {
  const body = { id: crypto.randomUUID(), agent: "plain", text: "Once" };
  const answers = await Promise.all(Array.from({ length: 10 }, () => ask("POST", "/v1/tasks", { body })));
  expect(answers.map((a) => a.status)).toEqual(Array.from({ length: 10 }, () => 202));
  await until(body.id, "done");
  expect(await db.select().from(runs)).toHaveLength(1);
  // Also long after, when it is over.
  expect((await got(ask("POST", "/v1/tasks", { body }))).body.state).toBe("done");
  expect(await code(ask("POST", "/v1/tasks", { body: { ...body, text: "Twice" } }))).toEqual([409, "other"]);
  expect(await code(ask("POST", "/v1/tasks", { as: "bot", body }))).toEqual([409, "other"]);
});

const post = (body: unknown, type?: string) => ask("POST", "/v1/tasks", { body, ...(type && { type }) });
test("a request with a mistake says what is wrong and starts nothing", async () => {
  const good = { id: crypto.randomUUID(), agent: "plain", text: "Hello" };
  const { body: misspelled } = await got(post({ ...good, dollar: 1 }));
  expect(misspelled.error).toMatchObject({ code: "wrong", message: expect.stringContaining("dollar") as string });
  expect(await code(post({ ...good, id: "1" }))).toEqual([400, "wrong"]);
  expect(await code(post({ ...good, text: "" }))).toEqual([400, "wrong"]);
  expect(await code(post({ ...good, agent: "constructor" }))).toEqual([404, "noAgent"]);
  expect(await code(post("{"))).toEqual([400, "wrong"]);
  // A form on another website can send this without asking first.
  expect(await code(post(good, "text/plain"))).toEqual([415, "notJson"]);
  expect((await ask("PUT", "/v1/tasks", {})).status).toBe(405);
  expect(await code(ask("GET", "/v1/nothing", {}))).toEqual([404, "missing"]);
  expect(await code(ask("GET", "/v1/tasks?stat=done"))).toEqual([400, "wrong"]);
  expect(await db.select().from(runs)).toEqual([]);
});

test("a question is answered once, by a yes to exactly this call", async () => {
  const { id } = await begin("Note: buy ink", { agent: "clerk" });
  const { questions, result } = await until(id, "waiting");
  expect(questions).toMatchObject([{ tool: "write_note", fields: [["note", "buy ink"]] }]);
  expect(result).toContain("write that down");
  const open = (await (await ask("GET", "/v1/tasks?state=waiting")).json()) as { tasks: Task[] };
  expect(open.tasks).toMatchObject([{ id, questions }]);
  const say = (yes: boolean, call = questions[0]!.call) =>
    ask("POST", `/v1/tasks/${id}/answers`, { body: { call, yes } });
  expect(await code(say(true, "another"))).toEqual([409, "decided"]);
  expect(noted).toEqual([]);
  // Two devices say yes at the same moment.
  expect((await Promise.all([say(true), say(true)])).map((a) => a.status)).toEqual([200, 200]);
  await until(id, "done");
  expect(noted).toEqual(["buy ink"]);
  expect(await code(say(false))).toEqual([409, "decided"]);
});

test("money: a caller can lower the limit of an agent and never raise it", async () => {
  expect((await begin("Hello", { dollars: 0.5 })).dollars.most).toBe(0.5);
  expect((await begin("Hello", { dollars: 500 })).dollars.most).toBe(1);
  await until((await begin("Hello", { agent: "poor" })).id, "limit");
  // Less than the longest answer costs is still enough to work with.
  await until((await begin("Hello", { dollars: 0.08 })).id, "done");
});

test("what a caller may spend a day holds for all the people it asks for together", async () => {
  await setKey(db, "web", keyOf("web"), all, 0.000_01);
  for (const person of ["ada", "bob"]) await until((await begin("Hello", {}, { person })).id, "limit", { person });
});

test("the list comes in pages, the newest first", async () => {
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.unshift((await begin(`Number ${i}`)).id);
  expect(await list()).toEqual(ids);
  expect(await list(`?before=${ids[0]}`)).toEqual(ids.slice(1));
});

test("a task keeps the tools it began with, and one that is gone gives an answer instead of a crash", async () => {
  const { id } = await begin("Note: buy ink", { agent: "clerk" });
  const { questions } = await until(id, "waiting");
  const clerk = parts.agents.get("clerk")!;
  parts.agents.set("clerk", { ...clerk, has: {}, tools: [] });
  await ask("POST", `/v1/tasks/${id}/answers`, { body: { call: questions[0]!.call, yes: true } });
  expect((await until(id, "done")).result).toContain("There is no such tool");
  parts.agents.set("clerk", clerk);
  expect(noted).toEqual([]);
});

/** After the first one the key may no longer read. */
async function* threeAndNoMore() {
  yield 1;
  await changeKey(db, "bot", { may: ["work"] });
  yield 2;
  yield 3;
}
test("whoever loses their key, or the right to read, hears nothing more of what they listen to", async () => {
  const request = new Request("http://service/", { headers: { Authorization: `Bearer ${keyOf("bot")}` } });
  const heard = async (sure?: number) => {
    await setKey(db, "bot", keyOf("bot"), all, 5);
    const numbers: number[] = [];
    for await (const one of whileAllowed(db, request, threeAndNoMore(), sure)) numbers.push(one);
    return numbers;
  };
  expect(await heard(0)).toEqual([1]);
  // It doesn't ask the database for every word.
  expect(await heard()).toEqual([1, 2, 3]);
});

test("a key that is meant for some agents sees and starts only these, also in an old task", async () => {
  await setKey(db, "bot", keyOf("bot"), all, 5);
  const { id } = await begin("Hello", { agent: "clerk" }, { as: "bot" });
  await until(id, "done", { as: "bot" });
  await changeKey(db, "bot", { agents: ["plain"] });
  const { agents } = (await (await ask("GET", "/v1/agents", { as: "bot" })).json()) as { agents: { name: string }[] };
  expect(agents.map(({ name }) => name)).toEqual(["plain"]);
  const body = { id: crypto.randomUUID(), text: "Hello" };
  const task = `/v1/tasks/${id}`;
  for (const [path, more] of [
    ["/v1/tasks", { ...body, agent: "clerk" }],
    [`${task}/messages`, body],
    [`${task}/answers`, { call: "x", yes: true }],
  ] as const)
    expect(await code(ask("POST", path, { as: "bot", body: more }))).toEqual([403, "notAllowed"]);
  // It may still read, stop and delete what it has.
  expect((await ask("POST", `${task}/stop`, { as: "bot" })).status).toBe(200);
  expect((await ask("DELETE", task, { as: "bot" })).status).toBe(200);
  await begin("Hello", {}, { as: "bot" });
});
