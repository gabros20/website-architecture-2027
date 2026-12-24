import { afterAll, beforeAll, expect, test } from "bun:test";
import { watch } from "./serve.ts";

const asked: { method: string; path: string; key: string | null; cookie: string | null; body: string }[] = [];
const service = Bun.serve({
  port: 0,
  async fetch(request) {
    const { pathname, search } = new URL(request.url);
    asked.push({
      method: request.method,
      path: pathname + search,
      key: request.headers.get("authorization"),
      cookie: request.headers.get("cookie"),
      body: await request.text(),
    });
    return Response.json({ tasks: [] }, { status: 202, headers: { "Set-Cookie": "a=b" } });
  },
});
let page: Awaited<ReturnType<typeof watch>>;
beforeAll(async () => {
  page = await watch({ service: service.url.origin, key: "the-key", port: 0 });
});
afterAll(() => Promise.all([service.stop(true), page.stop(true)]));

const ask = (path: string, headers: Record<string, string> = {}, more: RequestInit = {}) =>
  fetch(`http://localhost:${page.port}${path}`, { ...more, headers });
const own = { "Sec-Fetch-Site": "same-origin" };

test("the page passes requests on with the key, and never shows it", async () => {
  const sent = { ...own, Authorization: "Bearer another", Cookie: "c=d", "Content-Type": "application/json" };
  const answer = await ask("/v1/tasks?state=waiting", sent, { method: "POST", body: "{}" });
  expect([answer.status, await answer.json(), answer.headers.get("set-cookie")]).toEqual([202, { tasks: [] }, null]);
  expect(asked).toEqual([
    { method: "POST", path: "/v1/tasks?state=waiting", key: "Bearer the-key", cookie: null, body: "{}" },
  ]);
  const html = await (await ask("/")).text();
  const files = [...html.matchAll(/(?:src|href)="\.?\/?([^":]+\.(?:js|css))"/g)].map((found) => found[1]!);
  expect(files).toHaveLength(2);
  for (const file of files) {
    const text = await ask(`/${file}`);
    expect(text.status).toBe(200);
    expect(text.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(await text.text()).not.toContain("the-key");
  }
});

test("another site can't use the key: not from its page, and not with its name", async () => {
  asked.length = 0;
  for (const site of ["", "cross-site", "same-site", "none"])
    expect((await ask("/v1/tasks", { "Sec-Fetch-Site": site })).status).toBe(403);
  expect((await ask("/v1/tasks", { ...own, Host: "evil.example" })).status).toBe(421);
  expect((await ask("/", { Host: `evil.example:${page.port}` })).status).toBe(421);
  expect((await ask("/health", own)).status).toBe(404);
  expect(asked).toEqual([]);
  expect(page.hostname).toBe("127.0.0.1");
});

test("a service that is away is a sentence, not a crash", async () => {
  const lost = await watch({ service: "http://127.0.0.1:1", key: "k", port: 0 });
  const answer = await fetch(`http://localhost:${lost.port}/v1/tasks`, { headers: own });
  expect([answer.status, await answer.json()]).toMatchObject([502, { error: { code: "away" } }]);
  await lost.stop(true);
});
