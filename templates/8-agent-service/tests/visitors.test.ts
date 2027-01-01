// A website, the built service behind it, and a visitor in a real browser: everything between the button and the answer.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 5412;
const service = `http://localhost:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), "visitors-"));
const CSP =
  "default-src 'none'; script-src 'self' 'sha256-HASH'; connect-src 'self'; style-src 'self'; base-uri 'none'";
// This is all that a site adds.
const SCRIPT = `
  document.querySelector("[data-chat]").onclick = ({ currentTarget: button }) =>
    import("/api/ai/chat.js").then((chat) => chat.open(), () => (button.textContent = button.dataset.away));
`;
const page = (lang: string, title: string, text: string) =>
  `<!doctype html><html lang="${lang}"><title>${title}</title><main><h1>${title}</h1><p>${text}</p></main><button data-chat data-away="Nobody is here">Ask</button><script>${SCRIPT}</script></html>`;
const pages: Record<string, string> = {
  "/": page("en", "Paper shop", 'We sell paper. <a href="/prices">Prices</a>'),
  "/prices": page("en", "Prices", "A sheet costs one euro."),
};
pages["/prices"] = page("hu", "Prices", "A sheet costs one euro."); // hungarian
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": CSP.replace("HASH", new Bun.CryptoHasher("sha256").update(SCRIPT).digest("base64")),
};
/** Another cookie, or none: what a sign-out leaves behind. */
let isSomebodyElse = false;
/** A slow connection: a new question takes so many milliseconds. */
let slow = 0;
/** Forwards /api/* like Vercel and Caddy do for the static templates. */
const site = Bun.serve({
  port: 0,
  idleTimeout: 30,
  async fetch(request) {
    const { pathname, search } = new URL(request.url);
    if (!pathname.startsWith("/api/")) {
      const text = pages[pathname];
      return text ? new Response(text, { headers }) : new Response("no", { status: 404 });
    }
    const passed = new Headers(request.headers);
    passed.set("Host", new URL(service).host);
    if (isSomebodyElse) passed.delete("Cookie");
    if (request.method === "POST" && pathname.endsWith("/tasks")) await Bun.sleep(slow);
    return fetch(service + pathname + search, {
      method: request.method,
      headers: passed,
      body: request.body,
      signal: request.signal,
      redirect: "manual",
    }).catch(() => new Response("away", { status: 502 }));
  },
});

let server: Bun.Subprocess | undefined;
let view: Bun.WebView;
const logs: string[] = [];
const start = async () => {
  server = Bun.spawn([process.execPath, "--no-env-file", ".output/main.js"], {
    env: {
      PATH: process.env.PATH!,
      NODE_ENV: "production",
      SCRIPT: "on",
      PORT: String(PORT),
      API_KEY: "a-key-only-for-this-test-with-many-letters",
      DATABASE_URL: `pglite:${dir}/db`,
      SITE_URL: site.url.origin,
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  while (!(await fetch(`${service}/health`).catch(() => undefined))?.ok) await Bun.sleep(50);
};
beforeAll(() => {
  view = new Bun.WebView({
    width: 390,
    height: 844,
    console(type: string, ...args: unknown[]) {
      if (type === "error") logs.push(args.join(" "));
    },
  });
});
afterAll(async () => {
  view.close();
  server?.kill();
  await server?.exited;
  await site.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

const js = <T>(code: string) => view.evaluate<T>(code);
const inside = (selector: string) => `[...document.body.lastElementChild.shadowRoot.querySelectorAll("${selector}")]`;
const texts = (selector: string) => js<string[]>(`${inside(selector)}.map((e) => e.textContent)`);
async function until(code: string) {
  for (let i = 0; i < 200; i++, await Bun.sleep(50)) if (await js<boolean>(code).catch(() => false)) return;
  throw new Error(
    `Never: ${code}\n${await js<string>("document.body.lastElementChild.shadowRoot?.textContent ?? ''")}`,
  );
}
const visit = async (path: string) => {
  await view.navigate(new URL(path, site.url).href);
  await until("document.readyState === 'complete' && !!document.querySelector('[data-chat]')?.onclick");
};
const openChat = async (path: string) => {
  await visit(path);
  await js("document.querySelector('[data-chat]').click()");
  await until("document.body.lastElementChild.shadowRoot?.querySelector('dialog').open");
};
const ask = async (text: string) => {
  await js(
    `(() => { ${inside("textarea")}[0].value = ${JSON.stringify(text)}; ${inside("form")}[0].requestSubmit(); })()`,
  );
  await until(
    `${inside(".log")}[0].getAttribute("aria-busy") === "false" && ${inside(".answer")}.at(-1).textContent.length > 0`,
  );
};

test("the site doesn't need the service: while it is away, the button says so", async () => {
  await visit("/");
  await js("document.querySelector('[data-chat]').click()");
  await until("document.querySelector('[data-chat]').textContent === 'Nobody is here'");
  logs.length = 0;
  await start();
}, 30_000);

test("a visitor asks from the site, the agent reads a page of it, and the answer comes back as text", async () => {
  await openChat("/");
  expect(await js("document.cookie")).toBe("");
  expect((await texts("header p"))[0]).toContain("An AI answers here");
  await ask("What does it cost? page: /prices <img src=x onerror=alert(1)>");
  expect((await texts(".answer")).at(-1)).toContain("A sheet costs one euro");
  // A screen reader hears it once, when it is whole.
  expect((await texts("[role=status]"))[0]).toContain("A sheet costs one euro");
  expect((await texts(".asked"))[0]).toContain("<img src=x");
  expect(await js(`${inside(".log *")}.filter((e) => /^(IMG|SCRIPT|IFRAME)$/.test(e.tagName)).length`)).toBe(0);
  // The page can't read the number of the visitor.
  expect(await js("document.cookie")).toBe("");
}, 30_000);

test("the conversation is still there on the next page, in its language, and goes on", async () => {
  await openChat("/prices");
  // Whoever asks while the window still reads would press "Stop".
  await until(
    `${inside(".answer")}[0]?.textContent.includes("one euro") && ${inside(".log")}[0].getAttribute("aria-busy") === "false"`,
  );
  expect((await texts("header p"))[0]).toContain("egy AI válaszol"); // hungarian
  await ask("And the first page? page: /");
  expect(await texts(".asked")).toHaveLength(2);
  expect((await texts(".answer")).at(-1)).toContain("We sell paper");
}, 30_000);

test("the next person at the same computer doesn't see what was asked", async () => {
  const before = await js<string>("sessionStorage.getItem('ai-chat')");
  const isSeen = () => js<boolean>(`${inside(".asked")}.some((e) => e.checkVisibility({ visibilityProperty: true }))`);
  expect(await isSeen()).toBe(true);
  isSomebodyElse = true;
  // On the page that was open, and on the next one.
  for (const next of [
    () => js("document.body.lastElementChild.shadowRoot.querySelector('dialog').close()"),
    () => visit("/"),
  ]) {
    await next();
    await js(`sessionStorage.setItem('ai-chat', ${JSON.stringify(before)})`);
    await js("document.querySelector('[data-chat]').click()");
    await until("document.body.lastElementChild.shadowRoot?.querySelector('dialog').open");
    expect(await isSeen()).toBe(false);
    await until("sessionStorage.getItem('ai-chat') === null");
    expect(await texts(".log *")).toEqual([]);
  }
  isSomebodyElse = false;
  await js(`sessionStorage.setItem('ai-chat', ${JSON.stringify(before)})`);
  await openChat("/");
  await until(`${inside(".answer")}.length === 2 && ${inside(".log")}[0].getAttribute("aria-busy") === "false"`);
}, 30_000);

test("deleting takes it from the service too", async () => {
  const { id } = await js<{ id: string }>("JSON.parse(sessionStorage.getItem('ai-chat'))");
  const status = () => js<number>(`fetch("/api/ai/v1/tasks/${id}").then((r) => r.status)`);
  expect(await status()).toBe(200);
  await js(`${inside(".quiet")}[0].click()`);
  expect(await texts(".log *")).toEqual([]);
  for (let i = 0; i < 100 && (await status()) !== 404; i++) await Bun.sleep(30);
  expect(await status()).toBe(404);
  expect(await js("sessionStorage.getItem('ai-chat')")).toBe(null);
}, 30_000);

test("every control has a name, the page stays as wide as the phone, and nothing broke a rule", async () => {
  expect(await js(`${inside("button")}.filter((b) => !b.textContent.trim()).length`)).toBe(0);
  expect(await js(`${inside("dialog")}[0].getBoundingClientRect().width <= innerWidth`)).toBe(true);
  expect(await js(`${inside("textarea")}[0].labels.length`)).toBe(1);
  expect(logs).toEqual([]);
});

test("stop and delete count for a question that is still on its way", async () => {
  slow = 400;
  await openChat("/");
  const send = (text: string) =>
    js(`(() => { ${inside("textarea")}[0].value = "${text}"; ${inside("form")}[0].requestSubmit(); })()`);
  const press = (selector: string) => js(`${inside(selector)}[0].click()`);
  await send("Tell me something, slowly");
  await Bun.sleep(50);
  await press(".main");
  await until(`${inside(".answer")}[0].textContent.includes("Stopped")`);

  await press(".quiet");
  await send("Tell me something, slowly");
  await Bun.sleep(50);
  await press(".quiet");
  await Bun.sleep(1000);
  expect(await texts(".log *")).toEqual([]);
  expect(await js("sessionStorage.getItem('ai-chat')")).toBe(null);
  const left = await js<{ tasks: unknown[] }>("fetch('/api/ai/v1/tasks').then((r) => r.json())");
  expect(left.tasks).toEqual([]);
  slow = 0;
}, 30_000);
