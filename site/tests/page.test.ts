// The rules of the page, checked on the source, and the page itself, checked in a real browser (Bun.WebView:
// WebKit on macOS, the installed Chrome on Linux). Both run in about a second.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import pkg from "../package.json";

const path = join(import.meta.dirname, "../public/index.html");
const source = await Bun.file(path).text();

test("is one complete document, and only its pictures are files of their own", () => {
  expect(source).toStartWith("<!DOCTYPE html>");
  expect(source).toMatch(/<html lang="[a-z]/);
  for (const need of [/<title>.{5,70}<\/title>/, /name="viewport"/, /name="description" content=".{50,170}"/, /rel="icon"/])
    expect(source).toMatch(need);
  // Nothing loads from another file or host: no src, stylesheet, import or fetch.
  const loads = [...source.matchAll(/<(?:script|img|iframe|video|audio|source)[^>]*\ssrc="([^"]*)"|<link[^>]*rel="(?:stylesheet|preload)"|@import|\bfetch\(|import\(/g)];
  expect(loads.filter((m) => !m[1]?.startsWith("/shots/")).map((m) => m[0])).toEqual([]);
  for (const [, shot] of source.matchAll(/src="(\/shots\/[^"]+)"/g)) expect(existsSync(join(path, "..", shot!))).toBe(true);
});

test("stays small and safe", () => {
  expect(Bun.gzipSync(source).length / 1024).toBeLessThan(40);
  expect(source).not.toMatch(/\b(?:alert|confirm|prompt|eval)\(|new Function|\son[a-z]+="/);
});

// A browser from here on. The strict policy from _headers is applied, so a blocked script fails a test.
const headers = await Bun.file(join(import.meta.dirname, "../public/_headers")).text();
const csp = headers.match(/Content-Security-Policy: (.*)/)![1]!;
const server = Bun.serve({
  port: 0,
  fetch: (request) => new URL(request.url).pathname.startsWith("/shots/")
    ? new Response(Bun.file(join(path, "..", new URL(request.url).pathname)))
    : new Response(source, { headers: { "content-type": "text/html", "content-security-policy": csp } }),
});
const logs: string[] = [];
let view: Bun.WebView;
const js = <T>(code: string) => view.evaluate(code) as Promise<T>;
const click = (key: string) => js(`document.querySelector('[data-key="${key}"]').click()`);
/** Opens an address and waits until its script has drawn everything. On a busy machine navigate() can return earlier. */
async function open(url: string) {
  await view.navigate(url);
  await js("new Promise((done) => (document.readyState === 'complete' ? done(1) : addEventListener('load', () => done(1))))");
}

beforeAll(async () => {
  view = new Bun.WebView({
    width: 390,
    height: 844,
    console: (type: string, ...args: unknown[]) => void (type === "error" && logs.push(args.join(" "))),
  });
  await open(server.url.href);
}, 30_000); // opening a browser on a busy machine can take longer than a test may
afterAll(() => {
  view.close();
  server.stop(true);
});

test("every short address leads somewhere, and the old addresses of the Astro demo still work", () => {
  const moved: Record<string, string> = pkg.config.hosting.redirects;
  const links = [...source.matchAll(/href="(\/[\w-]+)"/g)].map((m) => m[1]!);
  expect(new Set(links).size).toBe(6);
  for (const link of links) expect(moved[link]).toStartWith("https://");
  for (const old of ["/hu", "/hu/*", "/en", "/en/*"]) expect(moved[old]).toStartWith(new URL(moved["/astro"]!).origin);
});

test("picks the smallest template for what you need", async () => {
  const names = await js<string[]>("[...document.querySelectorAll('[data-step]')].map((el) => el.dataset.name)");
  const cases: [string[], number[]][] = [
    [[], [0]],
    [["pages"], [1]],
    [["packages"], [1]],
    [["pages", "content"], [2]],
    [["pages", "parts"], [3]],
    [["content", "parts"], [3]],
    [["login", "parts"], [4]],
    [["login", "data"], [5]],
    [["data"], [5]],
    [["content", "login"], [2, 4]],
    [["content", "parts", "data"], [2, 5]],
  ];
  for (const [needs, steps] of cases) {
    await js(`state.set({ needs: ${JSON.stringify(needs)} })`);
    expect(await js("document.querySelector('#answer h3').textContent")).toBe(steps.map((step) => names[step]).join(" and "));
    expect(await js("document.querySelector('#command').textContent.split('\\n').length")).toBe(steps.length);
  }
  await js("state.set({ needs: [] })");
});

test("keeps the choice after a reload, and the focus on the button", async () => {
  await js(`document.querySelector('[data-key="login"]').focus()`);
  await click("login");
  expect(await js("document.activeElement.dataset.key")).toBe("login");
  await open(server.url.href);
  expect(await js(`document.querySelector('[data-key="login"]').getAttribute("aria-pressed")`)).toBe("true");
  expect(await js("[...document.querySelectorAll('.demo.fits')].map((el) => el.id).join()")).toBe("react-app");
});

test("escapes what it prints", async () => {
  expect(await js("String(html`<b>${'<img onerror=x>'}</b>`)")).toBe("<b>&#60;img onerror=x&#62;</b>");
});

test("fits a phone, has names on every control and one main heading", async () => {
  for (const width of [320, 390, 1280]) {
    await view.resize(width, 844);
    expect(await js("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
  }
  expect(await js("document.querySelectorAll('h1').length")).toBe(1);
  expect(await js("[...document.querySelectorAll('button, a:not([aria-hidden])')].filter((e) => !(e.ariaLabel || e.textContent.trim())).length")).toBe(0);
  expect(await js("[...document.querySelectorAll('.button, .swatch, .input')].filter((e) => e.offsetHeight < 44).length")).toBe(0);
  expect(await js("[...document.querySelectorAll('.input')].filter((e) => !e.labels.length).length")).toBe(0);
});

test("switches theme and logs no errors", async () => {
  const background = "getComputedStyle(document.body).backgroundColor";
  const before = await js(background);
  await js(`document.querySelector('[data-do="theme"]').click()`);
  expect(await js(background)).not.toBe(before as string);
  expect(logs).toEqual([]);
});
