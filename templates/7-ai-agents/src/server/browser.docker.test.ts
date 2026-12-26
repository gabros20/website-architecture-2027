// The browser in a real sandbox. `bun run images` starts one and gives its address. Elsewhere this is skipped.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { run } from "../features/sandbox/project.server.ts";
import { onOwn } from "./sandbox.server.ts";

const { BOX_URL: url = "http://localhost", BOX_KEY: key = "", BOX_BROWSER } = process.env;
const real = test.skipIf(!BOX_BROWSER);
const box = onOwn(url, key, `browser-${crypto.randomUUID()}`);

const page = `<!doctype html><title>Ink</title><h1>Ink</h1>
<button onclick="this.textContent = 'Sold'; missing()">Buy</button>`;
const serve = `Bun.serve({ port: 3000, fetch: () => new Response(Bun.file("index.html")) });`;

beforeAll(async () => {
  if (!BOX_BROWSER) return;
  await box.write([
    { path: "index.html", content: page },
    { path: "serve.ts", content: serve },
  ]);
  // The command ends, and the server it started stays for the next ones.
  await run(box, "bun serve.ts > server.log 2>&1 & sleep 1");
});
afterAll(() => (BOX_BROWSER ? box.remove() : undefined));

real("a page opens, can be used, and tells its mistakes", async () => {
  expect(await run(box, "agent-browser open http://localhost:3000")).toMatchObject({ code: 0 });
  expect((await run(box, "agent-browser snapshot -i")).out).toContain('button "Buy"');
  expect((await run(box, "agent-browser find role button click --name Buy")).ok).toBe(true);
  expect((await run(box, "agent-browser snapshot -i")).out).toContain('button "Sold"');
  expect((await run(box, "agent-browser errors")).out).toContain("missing is not defined");
});

real("a screenshot is a PNG in the size that was asked for", async () => {
  await run(box, "agent-browser open http://localhost:3000");
  await run(box, "agent-browser set viewport 390 844 && agent-browser screenshot phone.png");
  const bytes = Buffer.from((await box.read("phone.png"))!);
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([390, 844]);
});

real("it reaches nothing outside, and a test of a project finds it as Chrome", async () => {
  expect((await run(box, "agent-browser open https://example.com")).ok).toBe(false);
  expect((await run(box, "/opt/google/chrome/chrome --version")).out).toContain("Chromium");
});
