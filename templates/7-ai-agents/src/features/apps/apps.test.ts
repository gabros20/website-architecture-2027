import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import dns from "node:dns";
import { createMCPClient } from "@ai-sdk/mcp";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { answerAuth } from "../../server/answer-auth.server.ts";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import type { outside } from "../../server/outside.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { addFile } from "../files/store.server.ts";
import { answerKnown, answerLogin, appLogin } from "./login.server.ts";
import { answerApp } from "./serve.server.ts";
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
  const auth = betterAuth({
    ...authOptions(db),
    rateLimit: { enabled: false },
    plugins: appLogin(open),
  });
  const getAuth = () => Promise.resolve(auth);
  answer = (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/mcp") return answerApp(request, () => Promise.resolve(db), getAuth);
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
});
beforeEach(() => {
  opened = [];
});
afterAll(() => site.stop(true));

let answer: (request: Request) => Promise<Response>;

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
async function letIn(who: string) {
  const page = to(await call(`/api/auth/oauth2/authorize?${wanted()}`, { who }));
  // Somebody who said yes before goes straight back.
  const asks = page.pathname === "/allow";
  const back = asks ? await said(await consent(who, page.searchParams.get("ask")!)) : page;
  const code = back.searchParams.get("code")!;
  return token({ grant_type: "authorization_code", code, redirect_uri: BACK, code_verifier: secret });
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

test("a login for something else, or without the right to the assistant, opens nothing", async () => {
  const wrong = (access: string) => call("/api/mcp", { body: {}, headers: { authorization: `Bearer ${access}` } });
  expect((await wrong("made.up.token")).status).toBe(401);
  // The cookie of the browser is no login for an app.
  expect((await call("/api/mcp", { who: "ada", body: {} })).status).toBe(401);
  const { access_token: access } = await letIn("ada");
  const [head, , sign] = access.split(".");
  const other = Buffer.from(JSON.stringify({ sub: people.bob!.id, azp: APP, aud: mcp() })).toString("base64url");
  expect((await wrong(`${head}.${other}.${sign}`)).status).toBe(401);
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

test("deleting an account takes its apps along", async () => {
  await letIn("bob");
  await db.delete(user).where(eq(user.id, people.bob!.id));
  expect(await db.select().from(oauthConsent).where(eq(oauthConsent.userId, people.bob!.id))).toEqual([]);
});
