// Several servers and many callers at the same moment. The database inside the other tests does one thing at a time and
// can't show this, so it needs a real, empty Postgres: RACE_URL=postgres://… bun test tasks/race.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { handle } from "../../app.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import type { Agent } from "../agents/read.server.ts";
import { askAgent } from "../team/ask.server.ts";
import { setKey } from "../callers/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { tool } from "../chat/tool.server.ts";
import { worker } from "../runs/start.server.ts";
import { claim, finish, stepped } from "../runs/store.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { holds, windows } from "../usage/tables.server.ts";
import { begin, forgetTasks, readTask, stop, tell } from "./store.server.ts";
import type { Task } from "./task.ts";

const url = process.env.RACE_URL;
const race = test.skipIf(!url);
const key = "a-key-only-for-the-race-of-many-servers";
const written: string[] = [];
let client: postgres.Sql;
let db: Db;
let servers: ReturnType<typeof worker>[] = [];
beforeAll(async () => {
  if (!url) return;
  client = postgres(url, { max: 50, onnotice: () => {} });
  const real = drizzle({ client, schema });
  await migrate(real, { migrationsFolder: "drizzle" });
  db = real;
  await setKey(db, "race", key, ["read", "work", "answer"], 1_000);
  servers = Array.from({ length: 5 }, () => worker(() => Promise.resolve(db), agents));
});
afterAll(async () => {
  await Promise.all(servers.map((server) => server.stop()));
  await client?.end();
});

const write_note = tool({
  about: "Writes a note",
  input: z.object({ note: z.string() }),
  run: ({ note }) => Promise.resolve(void written.push(note)),
});
const own = { about: "", instructions: "Be brief.", version: "1", dollars: 1, steps: 10, team: [] };
const agents = new Map<string, Agent>([
  ["plain", { ...own, name: "plain", tools: [], has: {} }],
  ["clerk", { ...own, name: "clerk", tools: ["write_note"], has: { write_note } }],
]);

const ask_agent = askAgent([...agents.values()]);
agents.set("lead", { ...own, name: "lead", team: ["plain", "clerk"], tools: ["ask_agent"], has: { ask_agent } });

/** Every server hears of everything at once: the worst case for "once". */
const poke = () => servers.forEach((server) => server.poke());
async function ask(method: string, path: string, body?: unknown) {
  const init =
    body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const request = new Request(`http://service${path}`, { method, ...init });
  request.headers.set("Authorization", `Bearer ${key}`);
  const answer = await handle({ db: () => Promise.resolve(db), agents, poke }, request);
  return { status: answer.status, body: (await answer.json()) as Task & { tasks: Task[] } };
}
const many = <T>(count: number, work: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: count }, (_, i) => work(i)));
async function all(group: string, done: (task: Task) => boolean) {
  for (let i = 0; i < 300; i++) {
    const { tasks } = (await ask("GET", `/v1/tasks?group=${group}`)).body;
    if (tasks.length && tasks.every(done)) return tasks;
    await Bun.sleep(100);
  }
  throw new Error("They never got there");
}

race(
  "fifty tasks, each sent three times to five servers, are fifty tasks",
  async () => {
    const group = { name: "crowd", dollars: 500 };
    const ids = Array.from({ length: 50 }, () => crypto.randomUUID());
    const sent = await many(150, (i) =>
      ask("POST", "/v1/tasks", { id: ids[i % 50], agent: "plain", text: `Number ${i % 50}`, group }),
    );
    expect(new Set(sent.map((answer) => answer.status))).toEqual(new Set([202]));
    const tasks = await all("crowd", (task) => task.state === "done");
    expect(tasks).toHaveLength(50);
    const worked = await db.select({ steps: runs.steps, lease: runs.lease }).from(runs);
    // One call of the model for each, by one server.
    expect(new Set(worked.map((run) => `${run.steps} ${run.lease}`))).toEqual(new Set(["1 1"]));
  },
  60_000,
);

race(
  "ten people say yes at once, and every note is written once",
  async () => {
    const group = { name: "notes", dollars: 500 };
    await many(10, (i) =>
      ask("POST", "/v1/tasks", { id: crypto.randomUUID(), agent: "clerk", text: `Note: number ${i}`, group }),
    );
    const waiting = await all("notes", (task) => task.state === "waiting");
    const said = await many(100, (i) => {
      const { id, questions } = waiting[i % 10]!;
      return ask("POST", `/v1/tasks/${id}/answers`, { call: questions[0]!.call, yes: true });
    });
    expect(new Set(said.map((answer) => answer.status))).toEqual(new Set([200]));
    await all("notes", (task) => task.state === "done");
    expect(written.toSorted()).toEqual(Array.from({ length: 10 }, (_, i) => `number ${i}`));
  },
  60_000,
);

race(
  "thirty tasks at once never spend more than their group may",
  async () => {
    const group = { name: "poor", dollars: 0.3 };
    await many(30, (i) =>
      ask("POST", "/v1/tasks", { id: crypto.randomUUID(), agent: "plain", text: `Slowly ${i}`, group }),
    );
    let most = 0;
    const look = async () => {
      for (const row of await db.select().from(windows))
        if (row.key.endsWith(":poor")) most = Math.max(most, row.used + row.held);
    };
    const watch = setInterval(() => void look(), 20);
    const tasks = await all("poor", (task) => task.state !== "working");
    clearInterval(watch);
    // They wait for each other's money, and there is enough for all of them.
    expect(new Set(tasks.map((task) => task.state))).toEqual(new Set(["done"]));
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(0.3 * DOLLAR);
    // Nothing stays put aside.
    expect(await db.select().from(holds)).toEqual([]);
  },
  60_000,
);

const parts = (i: number) => [1, 2, 3].map((n) => `Ask plain: part ${i}-${n}.`).join(" ");

race(
  "ten tasks with three helpers each: every helper starts once, and its result arrives once",
  async () => {
    const group = { name: "teams", dollars: 500 };
    await many(10, (i) => ask("POST", "/v1/tasks", { id: crypto.randomUUID(), agent: "lead", text: parts(i), group }));
    // Helpers belong to the group too.
    const tasks = await all("teams", (task) => task.state === "done");
    expect(tasks.map((task) => task.agent).toSorted()).toEqual([
      ...Array.from({ length: 10 }, () => "lead"),
      ...Array.from({ length: 30 }, () => "plain"),
    ]);
    for (const { id, agent } of tasks) {
      if (agent !== "lead") continue;
      const { result } = (await ask("GET", `/v1/tasks/${id}`)).body;
      const found = [...result!.matchAll(/You wrote: part (\d+-\d)/g)].map((match) => match[1]);
      expect(new Set(found).size).toBe(3);
    }
    const steps = await db
      .select({ steps: runs.steps })
      .from(runs)
      .innerJoin(threads, eq(threads.id, runs.threadId))
      .where(eq(threads.helper, "plain"));
    expect(steps.map((run) => run.steps)).toEqual(Array.from({ length: 30 }, () => 1));
  },
  60_000,
);

// The end of a run looks after its conversation, and a new message locks that. Each waited for the other.
race("a message at the very moment when a stopped answer ends goes through, and so does the end", async () => {
  const [id, owner] = [crypto.randomUUID(), "race/end"];
  const run = await db.transaction(async (tx) => {
    const wanted = { id, agent: "plain", text: "Go" };
    await begin(tx, { name: "race", owner }, wanted, agents.get("plain")!, "demo");
    return (await claim(tx, id))!;
  });
  await stop(db, owner, id);
  let more: Promise<unknown> | undefined;
  await db.transaction(async (tx) => {
    await stepped(tx, run, []);
    more = tell(db, owner, id, { id: crypto.randomUUID(), text: "And this" }).then(
      () => "heard",
      (error: unknown) => error,
    );
    // Long enough for it to stand in front of the row that this one changes.
    await Bun.sleep(500);
    await finish(tx, run, "stopped");
  });
  expect(await more).toBe("heard");
  poke();
  for (let i = 0; i < 100 && (await readTask(db, owner, id)).state !== "done"; i++) await Bun.sleep(100);
  expect((await readTask(db, owner, id)).result).toContain("And this");
});

race("a message that arrives while old tasks are deleted keeps its task", async () => {
  const [id, owner] = [crypto.randomUUID(), "race/old"];
  const { body } = await ask("POST", "/v1/tasks", { id: crypto.randomUUID(), agent: "plain", text: "Another" });
  for (let i = 0; i < 100 && (await readTask(db, "race", body.id)).state !== "done"; i++) await Bun.sleep(100);
  await begin(db, { name: "race", owner }, { id, agent: "plain", text: "Go" }, agents.get("plain")!, "demo");
  await stop(db, owner, id);
  const old = sql`now() - interval '31 days'`;
  await db.update(threads).set({ updatedAt: old }).where(eq(threads.id, id));
  let gone: Promise<number> | undefined;
  await db.transaction(async (tx) => {
    await tell(tx, owner, id, { id: crypto.randomUUID(), text: "Still here" });
    // The sweep has seen an old task that rests, because this isn't saved yet. Now it waits for us.
    gone = forgetTasks(db, 30);
    await Bun.sleep(500);
  });
  expect(await gone).toBe(0);
  expect((await readTask(db, owner, id)).id).toBe(id);
  await stop(db, owner, id);
});
