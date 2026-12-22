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

const type = (field: string, value: string) =>
  js(`(() => { const el = document.querySelector('#${field}'); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
const text = (selector: string) => js<string>(`document.querySelector('${selector}').textContent`);

test("shows what you type on the card and keeps it after a reload", async () => {
  await type("title", "Open press night");
  expect(await text(".front p")).toBe("Open press night");
  await type("date", "2027-04-02");
  expect(await text(".back .when")).toMatch(/^Friday,? 2 April, 18:00$/);
  await Bun.sleep(700);
  expect(await js("[...document.querySelectorAll('.face')].map((e) => getComputedStyle(e).visibility)")).toEqual(["hidden", "visible"]);
  await open(server.url.href);
  expect(await text(".front p")).toBe("Open press night");
  expect(await js("document.querySelector('#title').value")).toBe("Open press night");
});

test("changes paper and drawing and keeps the focus on the pressed button", async () => {
  await js(`document.querySelector('[data-key="d-rings"]').focus()`);
  await click("d-rings");
  await click("p-cobalt");
  expect(await js("document.activeElement.dataset.key")).toBe("d-rings");
  expect(await js("getComputedStyle(document.querySelector('.front')).backgroundColor")).toBe("rgb(32, 74, 190)");
  expect(await js<number>("document.querySelectorAll('.front circle').length")).toBeGreaterThan(10);
});

test("a link carries the whole card, accents included", async () => {
  await type("title", "Tűzőgép és könyvkötés");
  const link = await js<string>("toLink(card.get())");
  await js("localStorage.clear()");
  await open("about:blank");
  await open(server.url.href + link);
  expect(await text(".front p")).toBe("Tűzőgép és könyvkötés");
  expect(await js("location.hash")).toBe("");
});

test("takes only known values from a link", async () => {
  const bad = { title: "x".repeat(500), paper: "__proto__", drawing: "constructor", seed: "1", side: "up", extra: 1 };
  const card = await js<Record<string, unknown>>(`clean(fromLink(toLink(${JSON.stringify(bad)})))`);
  expect(card).toMatchObject({ paper: "vermilion", drawing: "rays", seed: 7, side: "front" });
  expect((card.title as string).length).toBe(60);
  expect(card).not.toHaveProperty("extra");
  expect(await js("fromLink('#card=%%%')")).toBeNull();
});

test("saves itself as a file that opens with your card", async () => {
  await type("title", "</script><b>Mine</b>");
  await js(`URL.createObjectURL = (blob) => { blob.text().then((t) => { window.saved = t; }); return "#top"; }`);
  await js(`document.querySelector('[data-do="save"]').click()`);
  const saved = await js<string>("new Promise((done) => setTimeout(() => done(window.saved), 100))");
  const other = Bun.serve({ port: 0, fetch: () => new Response(saved, { headers: { "content-type": "text/html" } }) });
  await open(other.url.href);
  expect(await text(".front p")).toBe("</script><b>Mine</b>");
  await open(server.url.href);
  other.stop(true);
});

test("escapes what it prints", async () => {
  expect(await js("String(html`<b>${'<img onerror=x>'}</b>`)")).toBe("<b>&#60;img onerror=x&#62;</b>");
  await js(`document.querySelector('[data-do="attack"]').click()`);
  expect(await text(".front p")).toBe("<img src=x onerror=steal()>");
  expect(await js("document.querySelectorAll('#card img').length")).toBe(0);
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
