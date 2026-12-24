// Several servers and many callers at the same moment. The database inside the other tests does one thing at a time and
// can't show this, so it needs a real, empty Postgres: RACE_URL=postgres://… bun test tasks/race.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { handle } from "../../app.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import type { Agent } from "../agents/read.server.ts";
import { setKey } from "../callers/store.server.ts";
import { runs } from "../chat/tables.server.ts";
import { tool } from "../chat/tool.server.ts";
import { worker } from "../runs/start.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { holds, windows } from "../usage/tables.server.ts";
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
const own = { about: "", instructions: "Be brief.", version: "1", dollars: 1, steps: 10 };
const agents = new Map<string, Agent>([
  ["plain", { ...own, name: "plain", tools: [], has: {} }],
  ["clerk", { ...own, name: "clerk", tools: ["write_note"], has: { write_note } }],
]);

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
    const over = (task: Task) => task.state !== "working";
    const watch = setInterval(() => {
      void db
        .select()
        .from(windows)
        .then((rows) => {
          for (const row of rows) if (row.key.endsWith(":poor")) most = Math.max(most, row.used + row.held);
        });
    }, 20);
    const tasks = await all("poor", over);
    clearInterval(watch);
    expect(new Set(tasks.map((task) => task.state))).toEqual(new Set(["done", "limit"]));
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(0.3 * DOLLAR);
    // Nothing stays put aside.
    expect(await db.select().from(holds)).toEqual([]);
  },
  60_000,
);
