import { sql } from "drizzle-orm";
import type { Agent } from "./features/agents/read.server.ts";
import { mayAsk, whoAsks, type Caller } from "./features/callers/store.server.ts";
import type { Right } from "./features/callers/tables.server.ts";
import { endCall, takeCall } from "./features/calls/call.server.ts";
import { handsOn, pictureOf } from "./features/computer/computer.server.ts";
import { Hands } from "./features/computer/step.ts";
import { formOf, inputOf } from "./features/flows/flow.ts";
import { boxName } from "./features/sandbox/tools.server.ts";
import {
  answer,
  begin,
  firstAgent,
  follow,
  listTasks,
  readTask,
  remove,
  stop,
  tell,
} from "./features/tasks/store.server.ts";
import { Expected } from "./lib/expected.ts";
import { requestForLog } from "./lib/log.server.ts";
import { sendEvents } from "./lib/sse.ts";
import { whatIsWrong } from "./lib/wrong.ts";
import { z } from "./lib/zod.ts";
import type { Db } from "./server/db.server.ts";
import type { Line } from "./server/line.server.ts";
import { models } from "./server/models.server.ts";
import { boxOf, hasSandbox } from "./server/sandbox.server.ts";

export interface Parts {
  /** Asked for in every request instead of kept: see db.server.ts. */
  db: () => Promise<Db>;
  agents: Map<string, Agent>;
  /** There may be something to work on. */
  poke: () => void;
  /** Where people can call. */
  line?: Line | undefined;
}

interface Asked extends Parts {
  open: Db;
  request: Request;
  url: URL;
  who: Caller;
  id: string;
}

const text = z.string().check(z.minLength(1), z.maxLength(100_000));
const dollars = z.number().check(z.gt(0), z.lte(10_000));
const name = z.string().check(z.regex(/^[\w.:-]{1,100}$/));
const STATES = [
  "working",
  "waiting",
  "away",
  "done",
  "stopped",
  "limit",
  "modelDown",
  "refused",
  "interrupted",
] as const;

// Strict everywhere: a misspelled field would otherwise be ignored in silence.
/** Who wrote the text, when it wasn't the person: see `Start` in client.ts. */
const by = z.optional(z.enum(["model", "stranger"]));
const Begin = z.strictObject({
  id: z.uuid(),
  agent: z.string(),
  text,
  by,
  dollars: z.optional(dollars),
  group: z.optional(z.strictObject({ name, dollars, hours: z.optional(z.int().check(z.gte(1), z.lte(24 * 366))) })),
});
const Tell = z.strictObject({ id: z.uuid(), text, by });
const Answer = z.strictObject({ call: z.string().check(z.maxLength(200)), yes: z.boolean() });
const Offer = z.strictObject({ agent: z.optional(z.string()), sdp: z.string().check(z.maxLength(100_000)) });
const Which = z.strictObject({
  state: z.optional(z.enum(STATES)),
  group: z.optional(name),
  parent: z.optional(z.uuid()),
  before: z.optional(z.uuid()),
});
const After = z.strictObject({
  after: z.prefault(z.coerce.number().check(z.gte(0), z.lte(Number.MAX_SAFE_INTEGER)), 0),
});

function read<S extends z.ZodMiniType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new Expected("wrong", whatIsWrong(result.error));
  return result.data;
}

async function body<S extends z.ZodMiniType>(schema: S, request: Request) {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) throw new Expected("notJson");
  return read(
    schema,
    await request.json().catch(() => {
      throw new Expected("wrong", "The body is not JSON");
    }),
  );
}

const query = <S extends z.ZodMiniType>(schema: S, url: URL) => read(schema, Object.fromEntries(url.searchParams));

/** Every address of the service. A new one needs a line in docs/agent-architecture.md first. */
export const routes: [method: string, path: string, right: Right, answer: (asked: Asked) => Promise<Response>][] = [
  ["GET", "/v1/agents", "read", listAgents],
  ["POST", "/v1/tasks", "work", beginTask],
  [
    "GET",
    "/v1/tasks",
    "read",
    async ({ open, who, url }) => json({ tasks: await listTasks(open, who.owner, query(Which, url)) }),
  ],
  ["GET", "/v1/tasks/:id", "read", task],
  [
    "DELETE",
    "/v1/tasks/:id",
    "work",
    async ({ open, line, who, id }) => {
      // Whoever still talks would begin the same task anew.
      if (line) await endCall(open, line, who.owner, id);
      const all = await remove(open, who.owner, id);
      // Whoever keeps the sandboxes deletes them after a week too, so a mistake here is no reason to fail.
      if (hasSandbox()) await Promise.allSettled(all.map((one) => boxOf(boxName(one)).remove()));
      return json({ removed: id });
    },
  ],
  ["GET", "/v1/tasks/:id/events", "read", events],
  [
    "POST",
    "/v1/tasks/:id/messages",
    "work",
    async (asked) => {
      await mayGoOn(asked);
      await tell(asked.open, asked.who.owner, asked.id, await body(Tell, asked.request));
      asked.poke();
      return task(asked, 202);
    },
  ],
  [
    "POST",
    "/v1/tasks/:id/answers",
    "answer",
    async (asked) => {
      await mayGoOn(asked);
      await answer(asked.open, asked.who.owner, asked.id, await body(Answer, asked.request));
      asked.poke();
      return task(asked);
    },
  ],
  [
    "POST",
    "/v1/tasks/:id/stop",
    "work",
    async (asked) => (await stop(asked.open, asked.who.owner, asked.id), task(asked)),
  ],
  // What its agent does at a computer. Whoever may say yes to it, may also take the mouse.
  ["GET", "/v1/tasks/:id/screen", "read", picture],
  ["POST", "/v1/tasks/:id/screen", "answer", useComputer],
  // Talking instead of writing. The sound never comes through here, only what a browser needs to reach the voice.
  ["POST", "/v1/tasks/:id/call", "work", takeCallFor],
  [
    "DELETE",
    "/v1/tasks/:id/call",
    "work",
    async ({ open, line, who, id }) => (line && (await endCall(open, line, who.owner, id)), json({})),
  ],
];

/** Whether the caller may still give work to the agent of this task. A helper belongs to whoever sent it. */
async function mayGoOn({ open, who, id }: Asked) {
  if (who.agents) mayAsk(who, await firstAgent(open, who.owner, id));
}

function listAgents({ agents, line, who }: Asked) {
  const own = [...agents.values()].filter((agent) => !who.agents || who.agents.includes(agent.name));
  const list = own.map(({ name: called, about, version, dollars: most, steps, has, flow }) => ({
    name: called,
    about,
    version,
    dollars: most,
    steps,
    tools: Object.entries(has).map(([tool, { about: does, risk = "confirm" }]) => ({ name: tool, about: does, risk })),
    ...(flow?.input && { input: formOf(flow.input) }),
    ...(line && !flow && { calls: true }),
  }));
  return Promise.resolve(json({ agents: list }));
}

async function beginTask(asked: Asked) {
  const wanted = await body(Begin, asked.request);
  const agent = asked.agents.get(wanted.agent);
  if (!agent) throw new Expected("noAgent");
  mayAsk(asked.who, agent.name);
  const its = agent.flow && inputOf(agent.flow, wanted.text);
  if (its && "wrong" in its) throw new Expected("wrong", its.wrong);
  await begin(asked.open, asked.who, wanted, agent, agent.model ?? models()[0]!.id);
  asked.poke();
  return task({ ...asked, id: wanted.id }, 202);
}

/** The task after something was done with it. Whoever may not read hears how it stands, and nothing of what is in it. */
async function task({ open, who, id }: Asked, status = 200) {
  const its = await readTask(open, who.owner, id);
  return json(who.may.includes("read") ? its : { id: its.id, state: its.state }, status);
}

async function picture({ open, who, id, url }: Asked) {
  const { after } = query(After, url);
  await readTask(open, who.owner, id);
  return pictureOf(open, id, after);
}

async function useComputer(asked: Asked) {
  const { open, who, id, request } = asked;
  const hands = await body(Hands, request);
  await mayGoOn(asked);
  await readTask(open, who.owner, id);
  if (!(await handsOn(open, id, hands))) throw new Expected("missing", "This task has used no computer");
  return json({});
}

async function takeCallFor({ open, line, agents, who, id, request, poke }: Asked) {
  if (!line) throw new Expected("noCalls");
  // The voice tells what is in the task, also what was there before the call.
  if (!who.may.includes("read")) throw new Expected("notAllowed", 'A call needs the right "read" too');
  const call = await takeCall(open, line, agents, who, { id, ...(await body(Offer, request)) });
  poke();
  return json(call, 201);
}

async function events({ open, who, id, url, request }: Asked) {
  const { after } = query(After, url);
  // Whether it is there, before the answer begins.
  await readTask(open, who.owner, id);
  return sendEvents(whileAllowed(open, request, follow(open, who.owner, id, after, request.signal)));
}

/** Milliseconds for which a key that was good is good. */
const SURE = 10_000;
/** A task can go on for hours. Whoever lost their key meanwhile, or its right to read, hears nothing more. */
export async function* whileAllowed<T>(db: Db, request: Request, source: AsyncIterable<T>, sure = SURE) {
  let asked = Date.now();
  for await (const one of source) {
    if (Date.now() - asked >= sure) {
      const who = await whoAsks(db, request).catch(() => undefined);
      if (!who?.may.includes("read")) return;
      asked = Date.now();
    }
    yield one;
  }
}

const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });

const UUID = "[0-9a-f]{8}-[0-9a-f-]{27}";
const table = routes.map(([method, path, right, run]) => {
  return { method, path: new RegExp(`^${path.replace(":id", `(?<id>${UUID})`)}$`, "i"), right, run };
});

/** Answers one request. It knows nothing of the server around it, so it runs wherever a Request comes in. */
export async function handle(parts: Parts, request: Request): Promise<Response> {
  const url = new URL(request.url);
  try {
    if (url.pathname === "/health") {
      await (await parts.db()).execute(sql`select 1`);
      return json({ ok: true });
    }
    const here = table.filter(({ path }) => path.test(url.pathname));
    if (!here.length) throw new Expected("missing");
    const open = await parts.db();
    const who = await whoAsks(open, request);
    const route = here.find(({ method }) => method === request.method);
    if (!route)
      return json({ error: { code: "method", message: `Use ${here.map((r) => r.method).join(" or ")}` } }, 405);
    if (!who.may.includes(route.right)) throw new Expected("notAllowed", `This key has no right "${route.right}"`);
    const id = route.path.exec(url.pathname)?.groups?.id?.toLowerCase() ?? "";
    return await route.run({ ...parts, open, request, url, who, id });
  } catch (error) {
    if (error instanceof Expected) return error.answer();
    // The reason stays in our log.
    console.error(
      requestForLog(request.method, url.pathname, (header) => request.headers.get(header)),
      error,
    );
    return json({ error: { code: "internal", message: "Something went wrong here. Try again" } }, 500);
  }
}
