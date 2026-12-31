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

test("an app without a service says so, instead of failing", async () => {
  for (const some of [{}, { AGENT_URL: "https://agents.example" }]) {
    const answer = await doorFor(some, () => Promise.resolve({ id: "ann" }))(
      new Request("https://app.example/api/ai/chat.js"),
    );
    expect([answer.status, ((await answer.json()) as { error: { code: string } }).error.code]).toEqual([503, "away"]);
  }
});

test("without a login nothing leaves the app, and nobody chooses another agent", async () => {
  expect((await send(null)).status).toBe(401);
  expect((await send("ann", { agent: "builder" })).status).toBe(400);
  expect(seen).toEqual([]);
});
