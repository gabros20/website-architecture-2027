import { beforeAll, beforeEach, expect } from "bun:test";
import { handle, type Parts } from "./app.ts";
import type { Agent } from "./features/agents/read.server.ts";
import { setKey } from "./features/callers/store.server.ts";
import { callers, type Right } from "./features/callers/tables.server.ts";
import { tool } from "./features/chat/tool.server.ts";
import { askAgent } from "./features/team/ask.server.ts";
import { worker } from "./features/runs/start.server.ts";
import type { Event, Task } from "./features/tasks/task.ts";
import { z } from "./lib/zod.ts";
import type { Db } from "./server/db.server.ts";
import { openPglite } from "./server/pglite.server.ts";

// Only for tests: a service in this process, with an empty database before each test.
export let db: Db;
export let parts: Parts;
export let team: ReturnType<typeof worker>;
/** What the tool of the clerk has written. */
export let noted: string[] = [];
export const keyOf = (name: string) => `key-for-tests-of-${name}`;
export const all: Right[] = ["read", "work", "answer", "for"];

const agent = (name: string, has: Agent["has"], more: Partial<Agent> = {}): [string, Agent] => {
  const own = { name, about: `The ${name}`, instructions: "Be brief.", version: "1", dollars: 1, steps: 10, team: [] };
  return [name, { ...own, tools: Object.keys(has), has, ...more }];
};
beforeAll(async () => {
  db = await openPglite("memory");
  const write_note = tool({
    about: "Writes a note",
    input: z.object({ note: z.string() }),
    run: ({ note }) => Promise.resolve(void noted.push(note)),
  });
  const read = tool({
    about: "Reads a page",
    risk: "read",
    gives: ["strangers"],
    input: z.object({ note: z.string() }),
    run: () => Promise.resolve("Words of a stranger"),
  });
  const agents = new Map([
    agent("plain", {}),
    agent("clerk", { write_note }),
    agent("stranger", { write_note: read }),
    agent("poor", {}, { dollars: 0.000_001 }),
  ]);
  const members = [...agents.values()];
  agents.set(...agent("lead", { ask_agent: askAgent(members) }, { team: members.map((member) => member.name) }));
  const open = () => Promise.resolve(db);
  team = worker(open, agents);
  parts = { db: open, agents, poke: team.poke };
});
beforeEach(async () => {
  noted = [];
  await db.delete(callers);
  await setKey(db, "web", keyOf("web"), all, 5);
  await setKey(db, "bot", keyOf("bot"), ["read", "work"], 5);
});

interface Ask {
  as?: string;
  person?: string;
  body?: unknown;
  type?: string;
}
export const ask = (method: string, path: string, { as = "web", person, body, type = "application/json" }: Ask = {}) =>
  handle(
    parts,
    new Request(`http://service${path}`, {
      method,
      headers: {
        ...(as && { Authorization: `Bearer ${keyOf(as)}` }),
        ...(person && { For: person }),
        ...(body !== undefined && { "Content-Type": type }),
      },
      ...(body !== undefined && { body: typeof body === "string" ? body : JSON.stringify(body) }),
    }),
  );
export const got = async (answer: Promise<Response>) => {
  const response = await answer;
  return {
    status: response.status,
    body: (await response.json()) as Task & { error: { code: string; message: string } },
  };
};
export const code = async (answer: Promise<Response>) => {
  const { status, body } = await got(answer);
  return [status, body.error.code];
};
export const begin = async (text: string, more: object = {}, as: Ask = {}) => {
  const id = crypto.randomUUID();
  const { status, body } = await got(ask("POST", "/v1/tasks", { ...as, body: { id, agent: "plain", text, ...more } }));
  expect(status).toBe(202);
  return body;
};
export const until = async (id: string, state: string, as: Ask = {}) => {
  for (let i = 0; i < 200; i++) {
    const { body } = await got(ask("GET", `/v1/tasks/${id}`, as));
    if (body.state === state) return body;
    await Bun.sleep(25);
  }
  throw new Error(`Never ${state}`);
};
export const listen = async (id: string, after = 0) => {
  const text = await (await ask("GET", `/v1/tasks/${id}/events?after=${after}`)).text();
  return [...text.matchAll(/^data: (.*)$/gm)].map(([, line]) => JSON.parse(line!) as Event);
};
export const list = async (query = "") =>
  ((await (await ask("GET", `/v1/tasks${query}`)).json()) as { tasks: Task[] }).tasks.map((t) => t.id);
export const wordsIn = (events: Event[]) =>
  events
    .flatMap((e) => e.parts)
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("");
