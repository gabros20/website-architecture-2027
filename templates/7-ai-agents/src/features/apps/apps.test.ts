import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import dns from "node:dns";
import { AgentCard, Role, TaskState, type Message, type Task } from "@a2a-js/sdk";
import { ClientFactory, ClientFactoryOptions, JsonRpcTransportFactory } from "@a2a-js/sdk/client";
import { HttpAgent } from "@ag-ui/client";
import { createMCPClient } from "@ai-sdk/mcp";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { answerAuth } from "../../server/answer-auth.server.ts";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import type { outside } from "../../server/outside.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as acting from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { pieces, runs, threads } from "../chat/tables.server.ts";
import { goOn } from "../runs/start.server.ts";
import { addFile } from "../files/store.server.ts";
import { decide, stop } from "../runs/store.server.ts";
import { answerKnown, answerLogin, appLogin } from "./login.server.ts";
import { agentCard } from "./agent.server.ts";
import { answerApp, answerOther, answerWindow } from "./serve.server.ts";
import { askingOf, disconnectApps, listApps } from "./store.server.ts";
import { oauthClient, oauthConsent } from "./tables.server.ts";
import { toolsForApps } from "./tools.server.ts";

const APP = "https://ink.example.com/app.json";
const BACK = "http://127.0.0.1:9/callback";
const about = {
  client_id: APP,
  client_name: "Ink",
  redirect_uris: [BACK],
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
};

let db: Db;
let site: ReturnType<typeof Bun.serve>;
let opened: string[] = [];
const people: Record<string, { id: string; cookie: string }> = {};

beforeAll(async () => {
  db = await openPglite("memory");
  site = Bun.serve({ port: 0, fetch: (request) => answer(request) });
  process.env.SITE_URL = `http://localhost:${site.port}`;
  process.env.APPS = "on";
  const open = ((address: string | URL) => {
    opened.push(String(address));
    return Promise.resolve(Response.json(about));
  }) as typeof outside;
  const logins = (more = {}) =>
    betterAuth({ ...authOptions(db), rateLimit: { enabled: false }, plugins: appLogin(open), ...more });
  let auth = logins();
  newSecret = () => {
    auth = logins({ secret: "b".repeat(40) });
  };
  const getAuth = () => Promise.resolve(auth);
  answer = (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/mcp") return answerApp(request, () => Promise.resolve(db), getAuth);
    if (pathname === "/api/agent") return answerOther(request, () => Promise.resolve(db), getAuth);
    if (pathname === "/api/screen") return answerWindow(request, () => Promise.resolve(db), getAuth);
    if (pathname === "/.well-known/agent-card.json")
      return Promise.resolve(Response.json(AgentCard.toJSON(agentCard())));
    if (pathname.startsWith("/.well-known/")) return answerKnown(request, getAuth);
    if (/^\/api\/auth\/(oauth2\/|jwks)/.test(pathname)) return answerLogin(request, getAuth);
    return answerAuth(request, getAuth);
  };
  for (const name of ["ada", "bob"]) {
    const signedUp = await call("/api/auth/sign-up/email", {
      body: { name, email: `${name}@example.com`, password: "long enough 1" },
    });
    const cookie = signedUp.headers.getSetCookie().map((c) => c.split(";")[0]);
    people[name] = { id: ((await signedUp.json()) as { user: { id: string } }).user.id, cookie: cookie.join("; ") };
  }
  // Makes two passwords, two accounts and a database. On a busy computer that takes longer than a test may.
}, 60_000);
beforeEach(() => {
  opened = [];
});
afterAll(() => site.stop(true));

let answer: (request: Request) => Promise<Response>;
/** As after a change of BETTER_AUTH_SECRET and a new start. */
let newSecret: () => void;

interface Sent {
  who?: string;
  body?: object | URLSearchParams;
  headers?: Record<string, string>;
  method?: string;
}
const call = (path: string, { who, body, headers, method }: Sent = {}) => {
  const form = body instanceof URLSearchParams;
  return fetch(new URL(path, site.url), {
    method: method ?? (body ? "POST" : "GET"),
    redirect: "manual",
    headers: {
      origin: `http://localhost:${site.port}`,
      ...(who && { cookie: people[who]!.cookie }),
      ...(body && !form && { "content-type": "application/json" }),
      ...headers,
    },
    ...(body && { body: form ? body : JSON.stringify(body) }),
  });
};
const never = () => Promise.reject(new Error("Nobody may get here"));
const to = (r: Response) => new URL(r.headers.get("location")!, site.url);
const secret = "a".repeat(64);
const agent = () => `http://localhost:${site.port}/api/agent`;
const screen = () => `http://localhost:${site.port}/api/screen`;
const mcp = () => `http://localhost:${site.port}/api/mcp`;
const wanted = (more: Record<string, string> = {}) =>
  String(
    new URLSearchParams({
      response_type: "code",
      client_id: APP,
      redirect_uri: BACK,
      scope: "assistant offline_access",
      state: "123",
      resource: mcp(),
      code_challenge: createHash("sha256").update(secret).digest("base64url"),
      code_challenge_method: "S256",
      ...more,
    }),
  );
const consent = (who: string, ask: string, accept = true) =>
  call("/api/auth/oauth2/consent", { who, body: { accept, oauth_query: ask } });

const said = async (answered: Response) => new URL(((await answered.json()) as { url: string }).url);

/** Everything an app does until it has its login. */
async function letIn(who: string, resource = mcp()) {
  const page = to(await call(`/api/auth/oauth2/authorize?${wanted({ resource })}`, { who }));
  // Somebody who said yes before goes straight back.
  const asks = page.pathname === "/allow";
  const back = asks ? await said(await consent(who, page.searchParams.get("ask")!)) : page;
  const code = back.searchParams.get("code")!;
  return token({ grant_type: "authorization_code", code, redirect_uri: BACK, code_verifier: secret, resource });
}
async function token(asked: Record<string, string>) {
  const got = await call("/api/auth/oauth2/token", {
    body: new URLSearchParams({ client_id: APP, resource: mcp(), ...asked }),
  });
  return { status: got.status, ...((await got.json()) as { access_token: string; refresh_token: string }) };
}
async function use(access: string, name: string, args: Record<string, unknown>) {
  const app = await createMCPClient({
    transport: { type: "http", url: mcp(), headers: { Authorization: `Bearer ${access}` } },
  });
  try {
    const done = (await app.callTool({ name, arguments: args })) as { content: { text: string }[]; isError?: boolean };
    return { text: done.content[0]!.text, failed: !!done.isError };
  } finally {
    await app.close();
  }
}

test("an app finds the way in by itself: from our address to the login and what it may ask for", async () => {
  const refused = await call("/api/mcp", { body: {} });
  expect(refused.status).toBe(401);
  const where = /resource_metadata="([^"]+)"/.exec(refused.headers.get("www-authenticate")!)![1]!;
  const resource = (await (await fetch(where)).json()) as { resource: string; authorization_servers: string[] };
  expect(resource.resource).toBe(mcp());
  const { origin, pathname } = new URL(resource.authorization_servers[0]!);
  const server = (await (await fetch(`${origin}/.well-known/oauth-authorization-server${pathname}`)).json()) as Record<
    string,
    unknown
  >;
  expect(server).toMatchObject({
    client_id_metadata_document_supported: true,
    code_challenge_methods_supported: ["S256"],
    authorization_endpoint: `${origin}/api/auth/oauth2/authorize`,
  });
  // Without these two, Claude doesn't use the address of the app as its name.
  expect(server.token_endpoint_auth_methods_supported).toContain("none");
  expect(server.registration_endpoint).toBeUndefined();
});

test("a stranger is sent to sign in first, and until then we open no address for anybody", async () => {
  const page = to(await call(`/api/auth/oauth2/authorize?${wanted()}`));
  expect(page.pathname).toBe("/allow");
  expect(page.searchParams.get("ask")).toBe(wanted());
  expect(opened).toEqual([]);
  expect(await db.select().from(oauthClient)).toEqual([]);
});

test("a person says yes, and the app reads their files, but never those of somebody else", async () => {
  await addFile(db, people.ada!.id, { id: crypto.randomUUID(), name: "a.txt", pages: ["The launch is in May."] });
  await addFile(db, people.bob!.id, { id: crypto.randomUUID(), name: "b.txt", pages: ["The launch is a secret."] });
  const page = to(await call(`/api/auth/oauth2/authorize?${wanted()}`, { who: "ada" }));
  expect(await askingOf(db, page.searchParams.get("ask")!)).toEqual({
    name: "Ink",
    host: "ink.example.com",
    back: "127.0.0.1:9",
    here: true,
  });
  const { access_token: access, status } = await letIn("ada");
  expect(status).toBe(200);
  const { text } = await use(access, "search_files", { query: "launch" });
  expect(text).toContain("May");
  expect(text).not.toContain("secret");
  expect((await listApps(db, people.ada!.id)).map((app) => [app.name, app.host])).toEqual([["Ink", "ink.example.com"]]);
  expect(await listApps(db, people.bob!.id)).toEqual([]);
});

test("a no gives the app nothing", async () => {
  const page = to(await call(`/api/auth/oauth2/authorize?${wanted()}`, { who: "bob" }));
  const back = await said(await consent("bob", page.searchParams.get("ask")!, false));
  expect(back.searchParams.get("error")).toBe("access_denied");
  expect(await listApps(db, people.bob!.id)).toEqual([]);
});

test("the address of an app can't lead us into our own network, or on to another address", async () => {
  const names = spyOn(dns, "lookup");
  const auth = betterAuth({ ...authOptions(db), rateLimit: { enabled: false }, plugins: appLogin() });
  names.mockImplementation(((_name: string, _options: object, done: (e: null, found: object[]) => void) =>
    done(null, [{ address: "169.254.169.254", family: 4 }])) as never);
  try {
    const client = "https://inside.example.com/app.json";
    const request = new Request(`${site.url}api/auth/oauth2/authorize?${wanted({ client_id: client })}`, {
      headers: { cookie: people.ada!.cookie },
    });
    const refused = await answerLogin(request, () => Promise.resolve(auth));
    expect(names).toHaveBeenCalled();
    expect(refused.headers.get("location") ?? "").not.toStartWith("/allow");
    expect(await db.select().from(oauthClient).where(eq(oauthClient.clientId, client))).toEqual([]);
  } finally {
    names.mockRestore();
  }
});

test("a request that somebody changed after we signed it is refused", async () => {
  const page = to(await call(`/api/auth/oauth2/authorize?${wanted()}`, { who: "bob" }));
  const ask = new URLSearchParams(page.searchParams.get("ask")!);
  ask.set("redirect_uri", "https://thief.dev/");
  expect((await consent("bob", String(ask))).ok).toBe(false);
  expect(await listApps(db, people.bob!.id)).toEqual([]);
});

test("an app can only send people back to an address that it named itself", async () => {
  const sent = await call(`/api/auth/oauth2/authorize?${wanted({ redirect_uri: "https://thief.dev/" })}`, {
    who: "ada",
  });
  expect(sent.headers.get("location") ?? "").not.toStartWith("https://thief.dev");
});

test("disconnecting works at once, although the login of the app is still good", async () => {
  const { access_token: access, refresh_token: refresh } = await letIn("ada");
  expect((await use(access, "list_files", {})).failed).toBe(false);
  await disconnectApps(db, people.ada!.id, APP);
  const now = await call("/api/mcp", { body: {}, headers: { authorization: `Bearer ${access}` } });
  expect(now.status).toBe(403);
  expect((await token({ grant_type: "refresh_token", refresh_token: refresh })).status).toBe(400);
  // The yes of somebody else to the same app doesn't count for her.
  await letIn("bob");
  const still = await call("/api/mcp", { body: {}, headers: { authorization: `Bearer ${access}` } });
  expect(still.status).toBe(403);
  await disconnectApps(db, people.bob!.id);
});

test("an app stops when its person may not act, and needs no new yes afterwards", async () => {
  const { access_token: access } = await letIn("ada");
  const ask = () => call("/api/mcp", { body: {}, headers: { authorization: `Bearer ${access}` } });
  const may = spyOn(acting, "mayAct").mockResolvedValue(false);
  expect((await ask()).status).toBe(403);
  may.mockRestore();
  expect((await use(access, "list_files", {})).failed).toBe(false);
  await disconnectApps(db, people.ada!.id);
});

test("a login for something else, or without the right to the assistant, opens nothing", async () => {
  const wrong = (access: string) => call("/api/mcp", { body: {}, headers: { authorization: `Bearer ${access}` } });
  expect((await wrong("made.up.token")).status).toBe(401);
  // The cookie of the browser is no login for an app.
  expect((await call("/api/mcp", { who: "ada", body: {} })).status).toBe(401);
  const { access_token: access } = await letIn("ada");
  const [head, , sign] = access.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: people.bob!.id, azp: APP, aud: mcp() })).toString("base64url");
  expect((await wrong(`${head}.${forged}.${sign}`)).status).toBe(401);
  await db.update(oauthConsent).set({ scopes: ["offline_access"] });
  expect((await wrong(access)).status).toBe(403);
  await disconnectApps(db, people.ada!.id);
});

test("an app asks the assistant, and the same question twice is worked on once", async () => {
  const { access_token: access } = await letIn("ada");
  const id = crypto.randomUUID();
  const first = JSON.parse((await use(access, "ask_assistant", { question: "Hello", id })).text) as {
    answer: string;
    status: string;
    see: string;
    conversation: string;
  };
  expect(first).toMatchObject({ status: "done", see: `http://localhost:${site.port}/chat/${id}` });
  expect(first.answer).not.toBe("");
  await use(access, "ask_assistant", { question: "Hello", id });
  const started: string[] = [];
  const asker = { db, userId: people.ada!.id, threadId: "", key: "", signal: new AbortController().signal };
  await toolsForApps((run) => started.push(run)).ask_assistant!.run({ question: "Hello", id }, asker);
  expect(started).toEqual([]);
  expect(await db.select().from(runs).where(eq(runs.threadId, id))).toHaveLength(1);
  expect(JSON.parse((await use(access, "read_answer", { id })).text)).toMatchObject({ answer: first.answer });
  // What an app writes can come from anywhere.
  const [thread] = await db.select().from(threads).where(eq(threads.id, id));
  expect(thread).toMatchObject({ userId: people.ada!.id, strangers: true });
});

test("an app can't read or go on with the conversation of somebody else", async () => {
  const { access_token: ada } = await letIn("ada");
  const { access_token: bob } = await letIn("bob");
  const id = crypto.randomUUID();
  await use(ada, "ask_assistant", { question: "Hello", id });
  expect(await use(bob, "read_answer", { id })).toEqual({ text: "There is no such answer", failed: true });
  expect(await use(bob, "ask_assistant", { question: "And?", conversation: id })).toMatchObject({ failed: true });
  expect(await db.select().from(runs).where(eq(runs.threadId, id))).toHaveLength(1);
});

test("while the assistant waits for a yes, an app can't decide for the person", async () => {
  const { access_token: access } = await letIn("ada");
  const id = crypto.randomUUID();
  await use(access, "ask_assistant", { question: "Hello", id });
  await db.update(runs).set({ status: "waiting", endedAt: null }).where(eq(runs.id, id));
  const more = await use(access, "ask_assistant", { question: "Yes, do it", conversation: id });
  expect(more).toEqual({ text: "This conversation is still busy with the question before", failed: true });
  expect((await db.select().from(runs).where(eq(runs.id, id)))[0]!.status).toBe("waiting");
  expect(JSON.parse((await use(access, "read_answer", { id })).text)).toMatchObject({
    status: "waiting",
    next: expect.stringContaining("yes or no") as string,
  });
});

test("the addresses of the login that this site doesn't use are not there", async () => {
  for (const path of [
    "oauth2/register",
    "oauth2/create-client",
    "oauth2/introspect",
    "oauth2/userinfo",
    "oauth2/get-clients",
    "admin/oauth2/create-client",
    "token",
  ])
    for (const method of ["GET", "POST"])
      expect([path, (await call(`/api/auth/${path}`, { who: "ada", method })).status]).toEqual([path, 404]);
  // The login service counts every address it is asked for in the database, so it never hears of a made-up one.
  expect((await answerKnown(new Request(new URL("/.well-known/anything", site.url)), never)).status).toBe(404);
});

test("an app that speaks the older MCP gets its answers too", async () => {
  const { access_token: access } = await letIn("ada");
  const old = await call("/api/mcp", {
    headers: { authorization: `Bearer ${access}`, accept: "application/json, text/event-stream" },
    body: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "old", version: "1" } },
    },
  });
  expect(old.status).toBe(200);
  expect(await old.text()).toContain('"protocolVersion":"2025-06-18"');
});

/** Another agent, with the official client of A2A. It finds everything by the card. */
async function other(access: string) {
  const fetchImpl = ((url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${access}`);
    return fetch(url, { ...init, headers });
  }) as typeof fetch;
  const options = { transports: [new JsonRpcTransportFactory({ fetchImpl })] };
  const factory = new ClientFactory(ClientFactoryOptions.createFrom(ClientFactoryOptions.default, options));
  return factory.createFromUrl(`http://localhost:${site.port}`);
}
const message = (words: string, more: Partial<Message> = {}) => ({
  tenant: "",
  message: {
    messageId: crypto.randomUUID(),
    contextId: "",
    taskId: "",
    role: Role.ROLE_USER,
    parts: [{ content: { $case: "text" as const, value: words }, metadata: undefined, filename: "", mediaType: "" }],
    metadata: undefined,
    extensions: [],
    referenceTaskIds: [],
    ...more,
  },
  configuration: undefined,
  metadata: undefined,
});
const words = (task: Task) =>
  task.artifacts.flatMap((a) => a.parts.map((p) => (p.content?.$case === "text" ? p.content.value : ""))).join("");
const fault = (work: Promise<unknown>) =>
  work.then(
    () => "no error",
    (error: Error) => error.message,
  );

test("another agent finds ours by its card, asks, and goes on in the same conversation", async () => {
  const { access_token: access } = await letIn("ada", agent());
  const us = await other(access);
  const asked = message("Hello from an agent");
  const task = (await us.sendMessage(asked)) as Task;
  expect(task.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
  expect(words(task)).not.toBe("");
  expect(words(await us.getTask({ tenant: "", id: task.id }))).toBe(words(task));
  // The same message again, after a lost connection, is the same task.
  expect(((await us.sendMessage(asked)) as Task).id).toBe(task.id);
  const second = (await us.sendMessage(message("And then?", { contextId: task.contextId }))) as Task;
  expect(second.contextId).toBe(task.contextId);
  expect(await db.select().from(runs).where(eq(runs.threadId, task.contextId))).toHaveLength(2);
  const [thread] = await db.select().from(threads).where(eq(threads.id, task.contextId));
  expect(thread).toMatchObject({ userId: people.ada!.id, strangers: true });
});

test("an agent can watch the answer grow, and gets the same words", async () => {
  const { access_token: access } = await letIn("ada", agent());
  const us = await other(access);
  let [id, sent, end] = ["", "", 0];
  for await (const { payload } of us.sendMessageStream(message("Hello"))) {
    if (payload?.$case === "task") id = payload.value.id;
    if (payload?.$case === "artifactUpdate") {
      const part = payload.value.artifact!.parts[0]!.content as { value: string };
      sent = payload.value.append ? sent + part.value : part.value;
    }
    if (payload?.$case === "statusUpdate") end = payload.value.status!.state;
  }
  expect(end).toBe(TaskState.TASK_STATE_COMPLETED);
  expect(sent).toBe(words(await us.getTask({ tenant: "", id })));
});

test("when another server begins the answer again, the new words replace the old ones", async () => {
  const us = await other((await letIn("ada", agent())).access_token);
  const { id } = (await us.sendMessage(message("Hello"))) as Task;
  await db.delete(pieces).where(eq(pieces.runId, id));
  await db.insert(pieces).values([
    { runId: id, seq: 1, parts: [{ type: "text", text: "Half an ans" }] },
    { runId: id, seq: 2, parts: [{ type: "all", parts: [{ type: "text", text: "All" }] }] },
    {
      runId: id,
      seq: 3,
      parts: [
        { type: "text", text: " of it" },
        { type: "end", status: "done" },
      ],
    },
  ]);
  const got: [boolean, string][] = [];
  for await (const { payload } of us.resubscribeTask({ tenant: "", id }))
    if (payload?.$case === "artifactUpdate")
      got.push([payload.value.append, (payload.value.artifact!.parts[0]!.content as { value: string }).value]);
  expect(got).toEqual([
    [false, "Half an ans"],
    [false, "All"],
    [true, " of it"],
  ]);
});

test("an agent that doesn't want to wait gets its task at once", async () => {
  const us = await other((await letIn("ada", agent())).access_token);
  const configuration = { acceptedOutputModes: [], taskPushNotificationConfig: undefined, returnImmediately: true };
  const { id, status } = (await us.sendMessage({ ...message("Hello"), configuration })) as Task;
  expect(status?.state).toBe(TaskState.TASK_STATE_WORKING);
  const done = async () => (await us.getTask({ tenant: "", id })).status?.state;
  while ((await done()) === TaskState.TASK_STATE_WORKING) await Bun.sleep(50);
  expect(await done()).toBe(TaskState.TASK_STATE_COMPLETED);
});

test("two people's agents may name their messages the same, and a made-up id is no accident", async () => {
  const ada = await other((await letIn("ada", agent())).access_token);
  const bob = await other((await letIn("bob", agent())).access_token);
  const same = message("Hello", { messageId: "1" });
  const [one, two] = [(await ada.sendMessage(same)) as Task, (await bob.sendMessage(same)) as Task];
  expect(one.id).not.toBe(two.id);
  expect(await fault(ada.getTask({ tenant: "", id: "x" }))).toMatch(/not found/i);
  expect(await fault(ada.sendMessage(message("Hello", { contextId: "x" })))).toContain("no such contextId");
  await disconnectApps(db, people.bob!.id);
});

test("an agent reads, stops and continues nothing that isn't its person's", async () => {
  const ada = await other((await letIn("ada", agent())).access_token);
  const bob = await other((await letIn("bob", agent())).access_token);
  const { id, contextId } = (await ada.sendMessage(message("Hello"))) as Task;
  await db.update(runs).set({ status: "waiting", endedAt: null }).where(eq(runs.id, id));
  expect(await fault(bob.getTask({ tenant: "", id }))).toMatch(/not found/i);
  expect(await fault(bob.cancelTask({ tenant: "", id, metadata: undefined }))).toMatch(/not found/i);
  expect(await fault(bob.sendMessage(message("And?", { contextId })))).toContain("no such conversation");
  // Its own agent sees who has to decide, and can't do it itself.
  const waits = await ada.getTask({ tenant: "", id });
  expect(waits.status?.state).toBe(TaskState.TASK_STATE_INPUT_REQUIRED);
  expect(JSON.stringify(waits.status?.message)).toContain(`/chat/${contextId}`);
  expect(await fault(ada.sendMessage(message("Yes", { contextId })))).toContain("still busy");
  expect(await fault(ada.sendMessage(message("Yes", { contextId, taskId: id })))).toContain("without taskId");
  const stopped = await ada.cancelTask({ tenant: "", id, metadata: undefined });
  expect(stopped.status?.state).toBe(TaskState.TASK_STATE_CANCELED);
  expect(await fault(ada.cancelTask({ tenant: "", id, metadata: undefined }))).not.toBe("no error");
  await disconnectApps(db, people.bob!.id);
});

test("a login for one address doesn't open the other, and disconnecting closes both", async () => {
  const ask = (path: string, access: string) =>
    call(path, { body: {}, headers: { authorization: `Bearer ${access}` } }).then((r) => r.status);
  const [forMcp, forAgent] = [(await letIn("ada")).access_token, (await letIn("ada", agent())).access_token];
  expect([await ask("/api/agent", forMcp), await ask("/api/mcp", forAgent)]).toEqual([401, 401]);
  expect(await ask("/api/agent", forAgent)).toBe(200);
  expect(await ask("/api/screen", forAgent)).toBe(401);
  const where = /resource_metadata="([^"]+)"/.exec(
    (await call("/api/agent", { body: {} })).headers.get("www-authenticate")!,
  )![1]!;
  expect(await (await fetch(where)).json()).toMatchObject({ resource: agent() });
  await disconnectApps(db, people.ada!.id);
  expect([await ask("/api/agent", forAgent), await ask("/api/mcp", forMcp)]).toEqual([403, 403]);
});

test("what goes wrong inside stays inside, and wrong questions get an answer of the protocol", async () => {
  const { access_token: access } = await letIn("ada", agent());
  const rpc = async (method: string, params: object, version = "1.0") => {
    const headers = { authorization: `Bearer ${access}`, "a2a-version": version };
    const got = await call("/api/agent", { body: { jsonrpc: "2.0", id: 7, method, params }, headers });
    return (await got.json()) as { id: number; error?: { code: number; message: string } };
  };
  expect((await rpc("SendMessage", {}, "0.1")).error!.message).toContain("not supported");
  expect(
    (await rpc("SendMessage", { message: { messageId: "1", parts: [{ url: "https://a.dev" }] } })).error!.message,
  ).toBe("Only text");
  expect((await rpc("SendStreamingMessage", { message: { messageId: "2", parts: [] } })).error).toBeDefined();
  expect((await rpc("ListTasks", {})).error).toBeDefined();
  expect((await rpc("Nothing", {})).error!.code).toBe(-32601);
  const log = spyOn(console, "error").mockImplementation(() => {});
  const broken = spyOn(db, "transaction").mockRejectedValue(new Error("password of the database"));
  const { id, error } = await rpc("SendMessage", { message: { messageId: "3", parts: [{ text: "Hello" }] } });
  broken.mockRestore();
  expect(log).toHaveBeenCalled();
  log.mockRestore();
  expect(id).toBe(7);
  expect(JSON.stringify(error)).not.toContain("password");
});

/** A chat window of somebody else, with the official client of AG-UI. It checks the order of the events by itself. */
function windowOf(access: string, threadId = crypto.randomUUID()) {
  const client = new HttpAgent({ url: screen(), threadId, headers: { authorization: `Bearer ${access}` } });
  const run = async (question?: string, resume?: string) => {
    const events: ({ type: string } & Record<string, unknown>)[] = [];
    if (question) client.addMessage({ id: crypto.randomUUID(), role: "user", content: question });
    const more = resume ? { resume: [{ interruptId: resume, status: "resolved" as const, payload: "yes" }] } : {};
    await client.runAgent(more, { onEvent: ({ event }) => void events.push({ ...event }) });
    const end = events.at(-1)!;
    return { events, end, outcome: end.outcome as { type: string; interrupts?: { id: string; message: string }[] } };
  };
  return { client, run };
}
const lastSaid = ({ messages }: HttpAgent) => messages.findLast((m) => m.role === "assistant" && m.content)?.content;

test("a chat window of another app shows the answer word by word, with its steps", async () => {
  const { client, run } = windowOf((await letIn("ada", screen())).access_token);
  const { events, outcome } = await run("When is the launch?");
  expect(outcome).toEqual({ type: "success" });
  expect(events[0]!.type).toBe("RUN_STARTED");
  expect(events.filter((e) => e.type === "TOOL_CALL_START").map((e) => e.toolCallName)).toContain("search_files");
  // What the tool found is for the assistant. The app hears that it is done.
  expect(JSON.stringify(events.filter((e) => e.type === "TOOL_CALL_RESULT"))).not.toContain("May");
  expect(lastSaid(client)).toBeTruthy();
  await run("And then?");
  const saved = await db.select().from(threads).where(eq(threads.userId, people.ada!.id));
  const [thread] = saved.filter((one) => one.title === "When is the launch?");
  expect(await db.select().from(runs).where(eq(runs.threadId, thread!.id))).toHaveLength(2);
});

test("in the window of another app too, the yes comes from the person on our page", async () => {
  const { client, run } = windowOf((await letIn("ada", screen())).access_token);
  const { outcome } = await run("Send me an email");
  expect(outcome.type).toBe("interrupt");
  const { id, message: why } = outcome.interrupts![0]!;
  expect(why).toContain(`http://localhost:${site.port}/chat/`);
  // The app says yes. That changes nothing.
  expect((await run(undefined, id)).outcome.type).toBe("interrupt");
  const [runId, , callId] = id.split("/") as [string, string, string];
  expect((await db.select().from(runs).where(eq(runs.id, runId)))[0]!.status).toBe("waiting");

  await decide(db, people.ada!.id, { run: runId, call: callId, yes: true });
  await goOn(db, runId);
  const { events, outcome: after } = await run(undefined, id);
  expect(after).toEqual({ type: "success" });
  // Only what is new, not the whole answer again.
  expect(events.some((e) => e.type === "TOOL_CALL_START")).toBe(false);
  expect(events.filter((e) => e.type === "TOOL_CALL_RESULT").map((e) => e.toolCallId)).toEqual([callId]);
  expect(lastSaid(client)).toBe("The email is on its way.");
});

test("a window reaches only the conversations that its app began for this person", async () => {
  const [ada, bob] = [(await letIn("ada", screen())).access_token, (await letIn("bob", screen())).access_token];
  const log = spyOn(console, "error").mockImplementation(() => {}); // the client writes every refusal down
  const threadId = crypto.randomUUID();
  const hers = windowOf(ada, threadId);
  const { outcome } = await hers.run("Send me an email");
  const { id } = outcome.interrupts![0]!;
  expect(await fault(windowOf(bob, threadId).run(undefined, id))).toContain("404");
  expect(await fault(windowOf(ada).run(undefined, id))).toContain("404");
  expect(await fault(windowOf(ada, threadId).run("Yes, do it"))).toContain("409");
  // The same names, another person: another conversation.
  expect((await windowOf(bob, threadId).run("Hello")).outcome).toEqual({ type: "success" });
  await stop(db, people.ada!.id, id.split("/")[0]!);
  expect((await windowOf(ada, threadId).run(undefined, id)).outcome).toEqual({ type: "cancelled" });
  log.mockRestore();
  await disconnectApps(db, people.bob!.id);
});

test("a window that asks nothing, or sends more than text, hears what is wrong", async () => {
  const { access_token: access } = await letIn("ada", screen());
  const ask = async (body: object) =>
    (await call("/api/screen", { body, headers: { authorization: `Bearer ${access}` } })).status;
  const names = { threadId: "1", runId: "2" };
  expect(await ask({})).toBe(400);
  expect(await ask(names)).toBe(400);
  expect(await ask({ ...names, messages: [{ role: "assistant", content: "Hi" }] })).toBe(400);
  const picture = [{ type: "text", text: "What is this?" }, { type: "image" }];
  expect(await ask({ ...names, messages: [{ role: "user", content: picture }] })).toBe(409);
  expect(await ask({ ...names, messages: [{ role: "user", content: "a".repeat(50_001) }] })).toBe(400);
  expect(await ask({ ...names, resume: [{ interruptId: "x" }] })).toBe(404);
});

test("deleting an account takes its apps along", async () => {
  await letIn("bob");
  await db.delete(user).where(eq(user.id, people.bob!.id));
  expect(await db.select().from(oauthConsent).where(eq(oauthConsent.userId, people.bob!.id))).toEqual([]);
});

// The last one, because everybody here is signed out afterwards.
test("after a new secret the apps go on with a new key, and what the old key signed is worth nothing", async () => {
  const { access_token: old, refresh_token: refresh } = await letIn("ada");
  expect((await use(old, "search_files", { query: "launch" })).failed).toBe(false);
  newSecret();
  await expect(use(old, "search_files", { query: "launch" })).rejects.toThrow();
  const now = await token({ grant_type: "refresh_token", refresh_token: refresh });
  expect(now.status).toBe(200);
  expect((await use(now.access_token, "search_files", { query: "launch" })).failed).toBe(false);
});
