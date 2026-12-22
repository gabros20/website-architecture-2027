// The rules of a single file, checked on the source, and the page itself, checked in a real browser (Bun.WebView:
// WebKit on macOS, the installed Chrome on Linux). Both run in about a second.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";

const path = join(import.meta.dirname, "../public/index.html");
const source = await Bun.file(path).text();

test("is one complete document that needs nothing else", () => {
  expect(source).toStartWith("<!DOCTYPE html>");
  expect(source).toMatch(/<html lang="[a-z]/);
  for (const need of [/<title>.{5,70}<\/title>/, /name="viewport"/, /name="description" content=".{50,170}"/, /rel="icon"/])
    expect(source).toMatch(need);
  // Nothing loads from another file or host: no src, stylesheet, import or fetch.
  const loads = [...source.matchAll(/<(?:script|img|iframe|video|audio|source)[^>]*\ssrc="([^"]*)"|<link[^>]*rel="(?:stylesheet|preload)"|@import|\bfetch\(|import\(/g)];
  expect(loads.filter((m) => !m[1]?.startsWith("data:")).map((m) => m[0])).toEqual([]);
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
  fetch: () => new Response(source, { headers: { "content-type": "text/html", "content-security-policy": csp } }),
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

test("counts, keeps the number after a reload and keeps the focus", async () => {
  await js(`document.querySelector('[data-key="add"]').focus()`);
  await click("add");
  await click("add");
  expect(await js("document.activeElement.dataset.key")).toBe("add");
  await open(server.url.href);
  expect(await js("document.querySelector('#count').textContent")).toBe("2");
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
  expect(await js("[...document.querySelectorAll('button, a')].filter((e) => !(e.ariaLabel || e.textContent.trim())).length")).toBe(0);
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
