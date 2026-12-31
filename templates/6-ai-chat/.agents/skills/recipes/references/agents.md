# Agents behind your app

Needs a running [agent service](https://github.com/gabros20/website-architecture-2027/tree/main/templates/8-agent-service), a project of its own next to this one. Your app keeps the key, says who is signed in, and passes requests on. The browser never sees the key, and nothing here waits for a model.

- **When:** people ask in their own words, or something has to go on after they closed the page. One text from one model call is [ai.md](ai.md).
- A key for this app, made in the service: `bun run key add shop --may read,work,for --dollars 10 --agents guide`, with the agents that this app uses. The dollars are for everybody together, in a day. Leave `answer` out as long as the agent has no tool that asks first. With it, set `answers: true` below.
- **The agent only knows what its tools give it.** For the data of this app, write it a tool that calls your API ([public-api.md](public-api.md)) with the person from `asker.userId`. It then gets what that person may see, and nothing else.
- **Whoever deletes their account takes their conversations along.** They are in the database of the service, so a job deletes them there, and tries again for three days while it is away. A visitor without an account has only a number in a cookie: for those set `KEEP_DAYS` in the service, or what they wrote stays for good.
- Every person reads only their own tasks. The service checks that, by the id that your app sends.
- `chat.js` is the window of the service, 5 KB, loaded with the first click. For a window of your own, copy `src/client.ts` of the service and start with `connect("/api/ai", "")`.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](jobs.md) |
| Pages | none |
| Settings | `AGENT_KEY`, `AGENT_URL` |
| Adds itself to | `server/jobs.ts`, `server/leaving.ts` |
| Tests | `src/features/agents/door.test.ts`, `src/features/agents/leaving.test.ts` |

## Where it stops

- **It needs a service that is at least as new.** The service refuses a field that it doesn't know, so update the service first, and then the door.
- There is no agent in this app. Without the service the button says that the assistant is away.
- One door leads to one agent.
- A suspended person can't get in, but a task that runs is finished.
- The agent knows nothing of this app until you give it a tool.
- For an assistant with pages, files and memory of its own start from `7-ai-agents` instead.

## Build on it

- **A tool for your data:** an address as in [public-api.md](public-api.md), and in the service a file in the `tools/` of the agent. Begin with one that only reads.
- **A second assistant** is a second route with another `agent` in `door.server.ts`.
- **A window of your own** uses `src/client.ts` of the service. The door stays as it is.
- **Keep:** who asks comes from the login of this app, and never from the browser.

## The code

```sh into=".env.example"
# The agent service behind /api/ai, and the key that it made for this app.
AGENT_URL=
AGENT_KEY=
```

The door is the same file as in the service. Don't change it here, change its settings.

```ts title="src/features/agents/front.ts"
// The door for browsers. A page never gets a key, so something in between has to add it and say who is asking. This is
// it: a request goes in, a response comes out, and it needs nothing but `fetch`. The service opens it for the visitors of
// one site (SITE_URL). An app with a server of its own copies this file into a route and says who is signed in.

export interface Front {
  /** The address of the service, or what answers a request inside the same program. */
  service: string | ((request: Request) => Promise<Response>);
  /** A key with the rights read, work and for. Its dollars are for all visitors together, for a day. */
  key: string;
  /** The only agent that people reach through here. */
  agent: string;
  /** Who is signed in, or null for nobody. Without it everybody may ask, and gets a random number in a cookie. */
  who?: (request: Request) => Promise<string | null | undefined>;
  /** The origin of the site, when requests arrive under another name because a proxy forwards them. */
  site?: string;
  /** The most one conversation may cost, and one person in a day. */
  dollars?: number;
  day?: number;
  /** Letters in one question. */
  longest?: number;
  /** People may say yes to what the agent wants to do. The key needs the right `answer` for that. */
  answers?: boolean;
}

const AWAY = "The assistant is away. Try again in a moment";
const COOKIE = "ai-visitor";
const MONTH = 30 * 24 * 60 * 60;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** What a browser may do. Everything else is not there. */
const OPEN = new RegExp(
  `^(GET /v1/tasks|POST /v1/tasks|(GET|DELETE) /v1/tasks/${UUID}|GET /v1/tasks/${UUID}/events|POST /v1/tasks/${UUID}/(messages|stop|answers))$`,
  "i",
);

/** The chat window. It is the same for everybody and holds no secret. */
const WINDOW = "/chat.js";

const no = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

export function front({ service, key, agent, who, site, answers = false, ...most }: Front) {
  const { dollars = 0.25, day = 1, longest = 4_000 } = most;

  /** The browser says where a request comes from. An old one only says it when something changes. */
  function isOwn(request: Request) {
    const from = request.headers.get("sec-fetch-site");
    if (from) return from === "same-origin";
    return request.method === "GET" || request.headers.get("origin") === (site ?? new URL(request.url).origin);
  }

  /** The id and the words of a question, and nothing else that came along. */
  async function questionOf(request: Request) {
    const { id, text, ...more } = (await request.json().catch(() => ({}))) as { id?: unknown; text?: unknown };
    const isRight = typeof id === "string" && typeof text === "string" && text.trim() && text.length <= longest;
    return isRight && !Object.keys(more).length ? { id, text } : undefined;
  }

  return async function answer(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // Whatever stands before it is where this door is, such as /api/ai.
    const [, at = "", path = ""] = /^([\w/-]*?)(\/v1\/.*|\/chat\.js)$/.exec(url.pathname) ?? [];
    const asked = `${request.method} ${path}`;
    const from = typeof service === "string" ? service : url.origin;
    const pass = (passed: Request) =>
      (typeof service === "string" ? fetch(passed) : service(passed)).catch(() => undefined);
    if (asked === `GET ${WINDOW}`) return (await pass(new Request(new URL(WINDOW, from)))) ?? no(502, "away", AWAY);
    if (!OPEN.test(asked) || (!answers && path.endsWith("/answers")))
      return no(404, "missing", "There is nothing here");
    if (!isOwn(request)) return no(403, "site", "Only the pages of this site may ask");

    const known = new RegExp(`(?:^|; )${COOKIE}=(${UUID})(?:;|$)`).exec(request.headers.get("cookie") ?? "")?.[1];
    // The number is made with the first question, not with a look at a page.
    const visitor = who ? undefined : (known ?? (asked === "POST /v1/tasks" ? crypto.randomUUID() : undefined));
    const person = who ? await who(request) : visitor;
    if (!person) return who ? no(401, "nobody", "Sign in first") : no(404, "missing", "There is nothing here");

    let body: unknown;
    if (request.method === "POST" && /\/(tasks|messages)$/.test(path)) {
      const question = await questionOf(request);
      if (!question) return no(400, "wrong", `Send an id and a text of at most ${longest} letters`);
      // One purse for each person, and it is full again every day. So a conversation from yesterday pays from the money of
      // today. That of the key is the one above it, for everybody.
      const purse = { name: "day", dollars: day, hours: 24 };
      body = path === "/v1/tasks" ? { ...question, agent, dollars, group: purse } : question;
    } else if (request.method === "POST") body = await request.json().catch(() => undefined);

    // Made new, so nothing that the browser sent along gets through.
    const passed = new Request(new URL(path + url.search, from), {
      method: request.method,
      headers: {
        Authorization: `Bearer ${key}`,
        For: person,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? null : JSON.stringify(body),
      signal: request.signal,
      redirect: "error",
    });
    const given = await pass(passed);
    // A visitor can do nothing about our key.
    if (given?.status === 401) console.error("The service doesn't know the key of this door");
    if (!given || given.status === 401) return no(502, "away", AWAY);

    const headers = new Headers({ "X-Accel-Buffering": "no" });
    for (const name of ["content-type", "cache-control"]) {
      const value = given.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (visitor && asked === "POST /v1/tasks") {
      const secure = url.protocol === "https:" || site?.startsWith("https:") ? "; Secure" : "";
      headers.set(
        "Set-Cookie",
        `${COOKIE}=${visitor}; Path=${at || "/"}; Max-Age=${MONTH}; HttpOnly; SameSite=Lax${secure}`,
      );
    }
    return new Response(given.body, { status: given.status, headers });
  };
}
```

```ts title="src/features/agents/door.server.ts"
import { front } from "./front.ts";

interface Settings {
  AGENT_URL: string;
  AGENT_KEY: string;
}

/** The people of this app, and one agent of the service. `who` reads the login. */
export const doorFor = ({ AGENT_URL, AGENT_KEY }: Settings, who: () => Promise<{ id: string } | null | undefined>) =>
  front({
    service: AGENT_URL,
    key: AGENT_KEY,
    agent: "guide",
    who: async () => (await who())?.id,
    // One conversation, and one person in a day.
    dollars: 0.5,
    day: 2,
  });
```

```ts title="src/features/agents/leaving.server.ts"
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { later } from "../jobs/store.server.ts";

/** What somebody said to an agent is in another database, so it doesn't go with the account by itself. */
export async function forgetTalks(db: Db, userId: string) {
  if (env().AGENT_URL) await later(db, "forgetTasks", { userId });
}
```

```ts title="src/features/agents/jobs.server.ts"
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { user } from "../account/tables.server.ts";
import type { Job } from "../jobs/store.server.ts";

/** Deletes everything that somebody has at the agent service. What it cost stays in the books there. */
export async function forgetTasks({ data, signal }: Job, db: Db) {
  const { userId } = data as { userId: string };
  // This was planned a moment before the account went. When that failed, they still want to read it.
  if (await db.$count(user, eq(user.id, userId))) throw new Error("The account is still there");
  const { AGENT_URL, AGENT_KEY } = env();
  const ask = async (path: string, method = "GET") => {
    const headers = { authorization: `Bearer ${AGENT_KEY}`, for: userId };
    const answer = await fetch(new URL(path, AGENT_URL), { method, headers, signal, redirect: "error" });
    // Helpers go with the task that asked them, so some are gone before their turn.
    if (!answer.ok && !(method === "DELETE" && answer.status === 404))
      throw new Error(`The agent service answered ${answer.status}`);
    return answer.json() as Promise<{ tasks: { id: string }[] }>;
  };
  // It gives at most a hundred at once.
  for (;;) {
    const { tasks } = await ask("/v1/tasks");
    if (!tasks.length) return;
    for (const { id } of tasks) await ask(`/v1/tasks/${id}`, "DELETE");
  }
}
forgetTasks.again = true;
```

```tsx title="src/features/agents/AskButton.tsx"
"use client";
import { type ReactNode, useState } from "react";

// The window comes from the service, so the build of this app must leave the address alone.
const load = (from = "/api/ai/chat.js") =>
  import(/* @vite-ignore */ /* turbopackIgnore: true */ from) as Promise<{ open: () => void }>;

/** Opens the chat window. Nothing of it loads before the click. */
export function AskButton({ children, away }: { children: ReactNode; away: string }) {
  const [isAway, setAway] = useState(false);
  const open = async () => {
    try {
      (await load()).open();
    } catch {
      setAway(true);
    }
  };
  return (
    <button type="button" className="button" onClick={() => void open()}>
      {isAway ? away : children}
    </button>
  );
}
```

TanStack Start, `src/routes/api/ai/$.ts`:

```ts
const answer = ({ request }: { request: Request }) => doorFor(env(), currentUser)(request);
export const Route = createFileRoute("/api/ai/$")({
  server: { handlers: { GET: answer, POST: answer, DELETE: answer } },
});
```

Next.js, `src/app/api/ai/[...path]/route.ts`:

```ts
const answer = (request: Request) => doorFor(env(), getUser)(request);
export { answer as GET, answer as POST, answer as DELETE };
```

```ts title="src/features/agents/door.test.ts"
import { afterAll, beforeEach, expect, test } from "bun:test";
import { doorFor } from "./door.server.ts";

// Stands in for the service, and writes down what arrives there.
let seen: { path: string; key: string | null; person: string | null; cookie: string | null; body: unknown }[] = [];
const service = Bun.serve({
  port: 0,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const [key, person, cookie] = ["authorization", "for", "cookie"].map((name) => request.headers.get(name));
    seen.push({
      path: pathname,
      key: key!,
      person: person!,
      cookie: cookie!,
      body: await request.json().catch(() => null),
    });
    return Response.json({ id: "1" }, { status: 202, headers: { "Set-Cookie": "a=b" } });
  },
});
afterAll(() => service.stop(true));
beforeEach(() => void (seen = []));

const settings = { AGENT_URL: service.url.origin, AGENT_KEY: "the-key" };
const send = (person: string | null, body: object = {}) =>
  doorFor(settings, () => Promise.resolve(person ? { id: person } : null))(
    new Request("https://app.example/api/ai/v1/tasks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        Cookie: "session=secret",
        For: "bob",
      },
      body: JSON.stringify({ id: crypto.randomUUID(), text: "Hello", ...body }),
    }),
  );

test("the service hears who is signed in, and gets neither the login nor what the browser says about itself", async () => {
  const answer = await send("ann");
  expect([answer.status, answer.headers.get("set-cookie")]).toEqual([202, null]);
  expect(seen).toMatchObject([{ path: "/v1/tasks", key: "Bearer the-key", person: "ann", cookie: null }]);
  expect(seen[0]!.body).toMatchObject({ agent: "guide", text: "Hello", dollars: 0.5 });
});

test("without a login nothing leaves the app, and nobody chooses another agent", async () => {
  expect((await send(null)).status).toBe(401);
  expect((await send("ann", { agent: "builder" })).status).toBe(400);
  expect(seen).toEqual([]);
});
```

```ts title="src/features/agents/leaving.test.ts"
import { afterAll, beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { leave } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { forgetTasks } from "./jobs.server.ts";

// Stands in for the service. A helper goes with the task that asked it, as there.
let talks: { id: string; of: string; parent?: string }[] = [];
let isAway = false;
const service = Bun.serve({
  port: 0,
  fetch(request) {
    if (isAway) return new Response("", { status: 503 });
    const own = talks.filter(({ of }) => of === request.headers.get("for"));
    if (request.method === "GET") return Response.json({ tasks: own.slice(0, 2) });
    const id = new URL(request.url).pathname.split("/")[3];
    const isThere = own.some((one) => one.id === id);
    talks = talks.filter((one) => one.id !== id && one.parent !== id);
    return Response.json({}, { status: isThere ? 200 : 404 });
  },
});
Object.assign(process.env, { AGENT_URL: service.url.origin, AGENT_KEY: "the-key" });
afterAll(() => service.stop(true));

let db: Db;
beforeEach(async () => {
  isAway = false;
  talks = [
    { id: "1", of: "ann" },
    { id: "2", of: "ann", parent: "1" },
    { id: "3", of: "ann" },
    { id: "4", of: "bob" },
  ];
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ann", name: "Ann", email: "ann@example.com" });
  await leave(db, "ann");
});
const run = () => runJobs(db, { forgetTasks });

test("what somebody said goes with their account, and nobody else's", async () => {
  await db.delete(user);
  expect(await run()).toBe(1);
  expect(talks.map(({ id }) => id)).toEqual(["4"]);
});

test("while the service is away it waits, and so it does while the account is still there", async () => {
  expect(await run()).toBe(0);
  await db.delete(user);
  isAway = true;
  await db.update(jobs).set({ runAt: new Date(0) });
  expect(await run()).toBe(0);
  expect([talks.length, await db.$count(jobs)]).toEqual([4, 1]);
});
```
