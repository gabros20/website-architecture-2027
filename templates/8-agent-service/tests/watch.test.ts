// The page of `bun run watch` in a real browser, with a service that answers when the test says so. Not after a second:
// on a busy computer the line had come and gone before anybody looked.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { watch } from "../watch/serve.ts";

const TASK = {
  id: "0198f0a0-0000-7000-8000-000000000001",
  agent: "researcher",
  title: "Compare two papers",
  state: "working",
  createdAt: new Date().toISOString(),
  dollars: { spent: 0.01, most: 0.5 },
  questions: [],
};
let answer = Promise.withResolvers<void>();
let started = 0;
const service = Bun.serve({
  port: 0,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    await answer.promise;
    if (pathname.endsWith("/agents")) return Response.json({ agents: [{ name: "researcher", about: "Looks it up" }] });
    if (pathname.endsWith("/events")) return new Response("", { headers: { "Content-Type": "text/event-stream" } });
    if (request.method === "POST") return (started++, Response.json(TASK, { status: 201 }));
    return Response.json(pathname.endsWith("/tasks") ? { tasks: [TASK] } : TASK);
  },
});
let page: Awaited<ReturnType<typeof watch>>;
let view: Bun.WebView;
beforeAll(async () => {
  page = await watch({ service: service.url.origin, key: "the-key", port: 0 });
  view = new Bun.WebView({ width: 390, height: 844 });
});
afterAll(() => {
  view.close();
  return Promise.all([service.stop(true), page.stop(true)]);
});

const js = <T>(code: string) => view.evaluate<T>(code);
async function until(code: string) {
  for (let i = 0; i < 100; i++, await Bun.sleep(50)) if (await js<boolean>(code).catch(() => false)) return;
  throw new Error(`Never: ${code}\n${await js<string>("document.body.innerText")}`);
}
/** Whether the line can be seen once it has faded in. The end is asked for, not waited for: on a busy computer this
 * browser, which nobody looks at, draws no pictures and its fades stand still. */
const LINE = `(() => {
  const line = document.querySelector(".progress");
  for (const fade of line.getAnimations()) fade.finish();
  return getComputedStyle(line).opacity === "1" && line.checkVisibility();
})()`;
const NO_LINE = "document.querySelector('.progress').hidden";

test("until the first answer, the page shows that it is on its way, and claims nothing", async () => {
  await view.navigate(`http://localhost:${page.port}/`);
  await until(LINE);
  expect(await js<string>("document.body.innerText")).not.toMatch(/No task yet|Nobody at work/);
  answer.resolve();
  await until("document.body.innerText.includes('Compare two papers')");
  await until(NO_LINE);
  expect(await js<string>("document.querySelector('#sum').textContent")).toBe("1 at work");
});

test("an impatient second click doesn't start the task twice", async () => {
  await view.navigate(`http://localhost:${page.port}/`);
  await until("document.querySelector('#agent').value === 'researcher'");
  answer = Promise.withResolvers();
  await js(`(() => {
    document.querySelector("#new").open = true;
    document.querySelector("#text").value = "Compare two papers";
    for (let i = 0; i < 2; i++) document.querySelector("#start button").click();
  })()`);
  await until(LINE);
  answer.resolve();
  await until("location.hash.length > 1");
  expect(started).toBe(1);
});
