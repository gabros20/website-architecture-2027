import { expect, spyOn, test } from "bun:test";
import { like, sql } from "drizzle-orm";
import { handle } from "./app.ts";
import { ask, code, db, keyOf, parts, until } from "./app.fake.ts";
import { setKey } from "./features/callers/store.server.ts";
import type { Task } from "./features/tasks/task.ts";
import { DOLLAR } from "./features/usage/cost.ts";
import { windows } from "./features/usage/tables.server.ts";
import { front, type Front } from "./front.ts";

const SITE = "https://site.example";
const service = (request: Request) => handle(parts, request);
const open = (more: Partial<Front> = {}) => front({ service, key: keyOf("web"), agent: "plain", ...more });

interface Sent {
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
}
const send = (door: ReturnType<typeof front>, method: string, path: string, { body, cookie, headers }: Sent = {}) =>
  door(
    new Request(`${SITE}/api/ai${path}`, {
      method,
      headers: {
        "Sec-Fetch-Site": "same-origin",
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(cookie && { Cookie: `other=1; ${cookie}` }),
        ...headers,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }),
  );
const question = (text = "Hello") => ({ id: crypto.randomUUID(), text });
const cookieOf = (answer: Response) => answer.headers.get("set-cookie")?.split(";")[0] ?? "";

test("a visitor asks, gets a number in a cookie, and reads only their own tasks with it", async () => {
  const door = open();
  const body = question();
  const answer = await send(door, "POST", "/v1/tasks", { body });
  expect(answer.status).toBe(202);
  const set = answer.headers.get("set-cookie")!;
  for (const word of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/api/ai", "Max-Age=2592000"])
    expect(set).toContain(word);
  expect(await answer.json()).toMatchObject({ id: body.id, agent: "plain" });
  const cookie = cookieOf(answer);
  const again = await send(door, "GET", `/v1/tasks/${body.id}`, { cookie });
  expect([again.status, again.headers.get("set-cookie")]).toEqual([200, null]);
  expect(await (await send(door, "GET", `/v1/tasks/${body.id}/events?after=0`, { cookie })).text()).toContain("Hello");

  const other = cookieOf(await send(door, "POST", "/v1/tasks", { body: question() }));
  expect(other).not.toBe(cookie);
  for (const path of ["", "/events"])
    expect((await send(door, "GET", `/v1/tasks/${body.id}${path}`, { cookie: other })).status).toBe(404);
  expect((await send(door, "DELETE", `/v1/tasks/${body.id}`, { cookie: other })).status).toBe(404);
  const list = async (mine: string) =>
    ((await (await send(door, "GET", "/v1/tasks", { cookie: mine })).json()) as { tasks: Task[] }).tasks.map(
      (t) => t.id,
    );
  expect(await list(cookie)).toEqual([body.id]);
  expect(await list(other)).not.toContain(body.id);
  expect((await send(door, "DELETE", `/v1/tasks/${body.id}`, { cookie })).status).toBe(200);
});

test("looking around makes no number: only a question does", async () => {
  const door = open();
  for (const path of ["/v1/tasks", `/v1/tasks/${crypto.randomUUID()}`]) {
    const answer = await send(door, "GET", path);
    expect([answer.status, answer.headers.get("set-cookie")]).toEqual([404, null]);
  }
  // A number that we never gave out, or something that is no number at all, opens nothing.
  for (const value of ["", "main", "../web", "x".repeat(400)])
    expect((await send(door, "GET", "/v1/tasks", { cookie: `ai-visitor=${value}` })).status).toBe(404);
});

test("the browser chooses neither the agent nor the money, and no way leads past the list", async () => {
  const door = open({ dollars: 0.05, day: 0.2 });
  for (const more of [{ agent: "clerk" }, { dollars: 100 }, { group: { name: "a", dollars: 100 } }])
    expect(await code(send(door, "POST", "/v1/tasks", { body: { ...question(), ...more } }))).toEqual([400, "wrong"]);
  const answer = await send(door, "POST", "/v1/tasks", { body: question() });
  const task = (await answer.json()) as Task;
  expect(task).toMatchObject({ agent: "plain", dollars: { most: 0.05 } });
  expect(task.group).toBe("day");
  const cookie = cookieOf(answer);
  const call = { call: "c", yes: true };
  for (const [method, path, body] of [
    ["GET", "/v1/agents"],
    ["GET", "/health"],
    ["GET", "/v1/tasks/../agents"],
    ["PUT", `/v1/tasks/${task.id}`],
    ["POST", `/v1/tasks/${task.id}/answers`, call],
  ] as const)
    expect(await code(send(door, method, path, { cookie, body }))).toEqual([404, "missing"]);
  // An app whose people are signed in may let them say yes.
  const theirs = open({ answers: true });
  expect(await code(send(theirs, "POST", `/v1/tasks/${task.id}/answers`, { cookie, body: call }))).toEqual([
    409,
    "decided",
  ]);
});

test("a question has an end, and so has its length", async () => {
  const door = open({ longest: 20 });
  expect(await code(send(door, "POST", "/v1/tasks", { body: question("x".repeat(21)) }))).toEqual([400, "wrong"]);
  const first = await send(door, "POST", "/v1/tasks", { body: question() });
  const { id } = (await first.json()) as Task;
  const cookie = cookieOf(first);
  const more = (text: string) => send(door, "POST", `/v1/tasks/${id}/messages`, { cookie, body: question(text) });
  expect(await code(more("x".repeat(21)))).toEqual([400, "wrong"]);
  expect((await more("And now?")).status).toBe(202);
});

test("another site gets nothing, also with an old browser that doesn't say where it comes from", async () => {
  const door = open({ site: SITE });
  const body = question();
  for (const from of ["cross-site", "same-site", "none"])
    expect(await code(send(door, "POST", "/v1/tasks", { body, headers: { "Sec-Fetch-Site": from } }))).toEqual([
      403,
      "site",
    ]);
  const old = (origin?: string) =>
    door(
      new Request("http://10.0.0.4:4409/api/ai/v1/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(origin && { Origin: origin }) },
        body: JSON.stringify(body),
      }),
    );
  expect((await old("https://evil.example")).status).toBe(403);
  expect((await old()).status).toBe(403);
  expect((await old(SITE)).status).toBe(202);
});

test("an app says who it is: nobody without a login, and nobody by a cookie of their own", async () => {
  let person: string | null = null;
  const door = open({ who: () => Promise.resolve(person) });
  expect(await code(send(door, "POST", "/v1/tasks", { body: question() }))).toEqual([401, "nobody"]);
  person = "ann@example.com";
  const body = question();
  const answer = await send(door, "POST", "/v1/tasks", { body, headers: { For: "bob", Authorization: "Bearer x" } });
  expect([answer.status, answer.headers.get("set-cookie")]).toEqual([202, null]);
  expect((await until(body.id, "done", { person: "ann@example.com" })).id).toBe(body.id);
  person = "bob";
  expect((await send(door, "GET", `/v1/tasks/${body.id}`)).status).toBe(404);
});

test("the money of a person has a day, and that of all visitors together too", async () => {
  await setKey(db, "web", keyOf("web"), ["read", "work", "for"], 0.000_001);
  const door = open();
  const first = await send(door, "POST", "/v1/tasks", { body: question() });
  const { id } = (await first.json()) as Task;
  const cookie = cookieOf(first);
  const state = async () => ((await (await send(door, "GET", `/v1/tasks/${id}`, { cookie })).json()) as Task).state;
  for (let i = 0; i < 100 && (await state()) === "working"; i++) await Bun.sleep(25);
  expect(await state()).toBe("limit");
  expect((await ask("GET", `/v1/tasks/${id}`)).status).toBe(404);
});

test("a conversation from yesterday counts against today", async () => {
  // Enough for one short answer.
  const door = open({ day: 0.06 });
  const first = await send(door, "POST", "/v1/tasks", { body: question("Yesterday") });
  const old = (await first.json()) as Task;
  const cookie = cookieOf(first);
  const state = async (id: string) => {
    const now = async () => ((await (await send(door, "GET", `/v1/tasks/${id}`, { cookie })).json()) as Task).state;
    while ((await now()) === "working") await Bun.sleep(25);
    return now();
  };
  expect(await state(old.id)).toBe("done");
  const itsDay = like(windows.key, "group:%");
  const change = (set: object) => db.update(windows).set(set).where(itsDay);
  const [its] = await db.select().from(windows).where(itsDay);
  expect(Math.round((its!.endsAt!.getTime() - Date.now()) / 3_600_000)).toBe(24);
  // A new day, in which another conversation has used up everything.
  await change({ endsAt: sql`now() - interval '1 second'` });
  const second = await send(door, "POST", "/v1/tasks", { body: question("Today"), cookie });
  expect(await state(((await second.json()) as Task).id)).toBe("done");
  await change({ used: 0.06 * DOLLAR });
  await send(door, "POST", `/v1/tasks/${old.id}/messages`, { body: question("More"), cookie });
  expect(await state(old.id)).toBe("limit");
});

test("the address can't write into the cookie", async () => {
  const answer = await open()(
    new Request(`${SITE}/a;Domain=example/v1/tasks`, {
      method: "POST",
      headers: { "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
      body: JSON.stringify(question()),
    }),
  );
  expect([answer.status, answer.headers.get("set-cookie")]).toEqual([404, null]);
});

test("a wrong key is our mistake: it goes to the log, and the visitor reads that nobody is there", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  expect(await code(send(open({ key: "x".repeat(30) }), "POST", "/v1/tasks", { body: question() }))).toEqual([
    502,
    "away",
  ]);
  expect(String(log.mock.calls[0])).toContain("key");
  log.mockRestore();
});

test("a service that is away is a sentence for the visitor", async () => {
  const door = open({ service: "http://127.0.0.1:1" });
  expect(await code(send(door, "POST", "/v1/tasks", { body: question() }))).toEqual([502, "away"]);
});
