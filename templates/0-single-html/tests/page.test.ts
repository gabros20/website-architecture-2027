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
  // The card takes a moment to turn.
  await js("Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished))");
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

test("a card from a link leaves your own card alone until you change it", async () => {
  await js("localStorage.clear()");
  await open("about:blank");
  await open(server.url.href);
  await type("title", "My own card");
  const link = await js<string>(`toLink({ ...card.get(), title: "Somebody else's" })`);
  await open("about:blank");
  await open(server.url.href + link);
  expect(await text(".front p")).toBe("Somebody else's");
  await js(`document.querySelector('[data-do="flip"]').click()`);
  await open("about:blank");
  await open(server.url.href);
  expect(await text(".front p")).toBe("My own card");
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
  await js(`URL.createObjectURL = (blob) => { window.saved = blob.text(); return "#top"; }`);
  await js(`document.querySelector('[data-do="save"]').click()`);
  const saved = await js<string>("window.saved");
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

// The drawing engine. Every tool with a field or a list stands on these.
const on = (steps: string) => js(`(() => { const box = document.body.appendChild(document.createElement("div")); try { ${steps} } finally { box.remove(); } })()`);

test("a field that is drawn from the state keeps its cursor and its half-written text", async () => {
  expect(
    await on(`
      const field = (text) => draw(box, html\`<label>Name <input value="\${text}"></label><p>\${text.length} signs</p>\`);
      field("Ada Lace");
      const input = box.querySelector("input");
      input.focus();
      input.setRangeText("X", 3, 3, "end"); // typed in the middle
      field(input.value);
      const typed = [box.querySelector("input") === input, document.activeElement === input, input.selectionStart, box.textContent];
      field("");
      return [...typed, input.value];`),
  ).toEqual([true, true, 4, "Name 9 signs", ""]);
});

test("what a visitor wrote into a field that is not in the state stays", async () => {
  expect(
    await on(`
      const note = (n) => draw(box, html\`<p>\${n}</p><input><textarea></textarea><details><summary>More</summary></details>\`);
      note(1);
      box.querySelector("input").value = "mine";
      box.querySelector("textarea").value = "too";
      box.querySelector("details").open = true;
      note(2);
      return [box.querySelector("p").textContent, box.querySelector("input").value, box.querySelector("textarea").value, box.querySelector("details").open];`),
  ).toEqual(["2", "mine", "too", true]);
});

test("choices show what the state says, whatever was clicked", async () => {
  expect(
    await on(`
      const form = (yes, size) => draw(box, html\`<input type="checkbox" \${yes && html\`checked\`}><select>\${["s", "m", "l"].map((one) => html\`<option \${one === size && html\`selected\`}>\${one}</option>\`)}</select>\`);
      const now = () => [box.querySelector("input").checked, box.querySelector("select").value];
      form(false, "m");
      const first = now();
      box.querySelector("input").click();
      box.querySelector("select").value = "l";
      form(false, "m");
      const refused = now();
      form(true, "s");
      return [first, refused, now()];`),
  ).toEqual([
    [false, "m"],
    [false, "m"],
    [true, "s"],
  ]);
});

test("a list with keys keeps its items through adding, removing and sorting", async () => {
  expect(
    await on(`
      const list = (...ids) => draw(box, html\`<ul>\${ids.map((id) => html\`<li data-key="\${id}"><input aria-label="\${id}"></li>\`)}</ul>\`);
      const items = () => [...box.querySelectorAll("li")];
      list("a", "b", "c");
      const [a, b, c] = items();
      c.firstChild.focus();
      c.firstChild.value = "mine";
      list("b", "c", "d");
      const removed = items()[0] === b && items()[1] === c && document.activeElement === c.firstChild;
      list("d", "c", "b");
      const sorted = items().map((li) => li.dataset.key).join("");
      list("x", "x", "c"); // a mistake, but nothing may get lost
      return [removed, sorted, items()[2] === c, c.firstChild.value, document.activeElement === c.firstChild, items().length, a.isConnected];`),
  ).toEqual([true, "dcb", true, "mine", true, 3, false]);
});

test("draws a thousand rows again while somebody types", async () => {
  const ms = await on(`
      const rows = (n) => draw(box, html\`\${Array.from({ length: 1000 }, (_, i) => html\`<p data-key="\${i}">Row \${i} <b>\${i === 500 ? n : "same"}</b></p>\`)}\`);
      rows(0);
      const start = performance.now();
      for (let n = 1; n <= 10; n++) rows(n);
      return (performance.now() - start) / 10;`);
  expect(ms).toBeLessThan(100); // far above what it takes, so only a real slowdown fails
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

// Both languages live in the file. These tests keep them complete and apart.
type Words = Record<string, unknown>;
const keys = (o: Words, at = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v as Words, `${at}${k}.`) : [`${at}${k}`])).sort();
const strings = (o: Words): string[] => Object.values(o).flatMap((v) => (typeof v === "object" ? strings(v as Words) : [String(v)]));
/** Everything a person can read or hear, without the code view, which shows the source as it is. */
const heard = `(() => { const body = document.body.cloneNode(true); body.querySelectorAll("script, #code").forEach((e) => e.remove());
  return [document.title, ...[...document.querySelectorAll("meta[content]")].map((e) => e.content), body.textContent,
    ...[...body.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label"))].join("\\n"); })()`;
const root = "({ lang: document.documentElement.lang, title: document.title, heading: document.querySelector('h1').textContent })";

test("has the same words in every language, and the HTML says the English ones", async () => {
  const words = await js<Record<string, Words>>("WORDS");
  for (const [code, own] of Object.entries(words)) {
    expect(keys(own)).toEqual(keys(words.en!));
    expect(strings(own).filter((s) => !s.trim())).toEqual([]);
    expect((own.pageTitle as string).length, code).toBeLessThanOrEqual(70);
  }
  const differ = await js<string[]>(`(() => { const page = new DOMParser().parseFromString(SOURCE, "text/html"), en = WORDS.en;
    return [...page.querySelectorAll("[data-t]")].filter((e) => e.textContent !== en[e.dataset.t]).map((e) => e.dataset.t)
      .concat([...page.querySelectorAll("[data-t-label]")].filter((e) => e.getAttribute("aria-label") !== en[e.dataset.tLabel]).map((e) => e.dataset.tLabel))
      .concat(page.title === en.pageTitle ? [] : ["pageTitle"], page.querySelector('meta[name="description"]').content === en.description ? [] : ["description"]); })()`);
  expect(differ).toEqual([]);
});

test("opens in both languages, and remembers the choice", async () => {
  await js("localStorage.clear()");
  await open(server.url.href);
  expect(await js<{ lang: string }>(root)).toMatchObject({ lang: "en" });
  await open(`${server.url.href}?lang=hu`);
  expect(await js<{ lang: string }>(root)).toMatchObject({ lang: "hu", title: await js<string>("WORDS.hu.pageTitle") });
  await open(server.url.href);
  expect(await js<{ lang: string }>(root)).toMatchObject({ lang: "hu" });
  await open(`${server.url.href}?lang=en`);
  expect(await js<{ lang: string }>(root)).toMatchObject({ lang: "en" });
  await open(`${server.url.href}?lang=xx`);
  expect(await js<{ lang: string }>(root)).toMatchObject({ lang: "en" });
});

test("switches the same page to the other language, and back", async () => {
  const link = "(({ textContent, lang, hreflang }) => ({ textContent, lang, hreflang, href: document.querySelector('#lang').getAttribute('href') }))(document.querySelector('#lang'))";
  expect(await js(link)).toEqual({ textContent: "Magyar", lang: "hu", hreflang: "hu", href: "?lang=hu" });
  await js("(window.stayed = true, document.querySelector('#lang').click())");
  expect(await js("[document.documentElement.lang, location.search, window.stayed]")).toEqual(["hu", "?lang=hu", true]);
  expect(await js(link)).toEqual({ textContent: "English", lang: "en", hreflang: "en", href: "?lang=en" });
  await js("document.querySelector('#lang').click()");
  expect(await js("[document.documentElement.lang, location.search, window.stayed]")).toEqual(["en", "?lang=en", true]);
});

test("shows no English sentence on the Hungarian page, and fits a phone there", async () => {
  await js("localStorage.clear()");
  await open(`${server.url.href}?lang=hu`);
  const words = await js<Record<string, Words>>("WORDS");
  const hungarian = strings(words.hu!);
  const english = strings(words.en!).filter((s) => s.includes(" ") && !hungarian.includes(s));
  expect(english.length).toBeGreaterThan(0);
  const page = await js<string>(heard);
  expect(english.filter((s) => page.includes(s))).toEqual([]);
  for (const width of [320, 360, 390]) {
    await view.resize(width, 844);
    expect(await js("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
  }
  expect(await js("[...document.querySelectorAll('.button, .swatch, .input')].filter((e) => !e.hidden && e.offsetHeight < 44).length")).toBe(0);
  // At 360 px the header takes two rows at most.
  await view.resize(360, 780);
  expect(await js<number>("new Set([...document.querySelectorAll('header .brand, header nav a, header .button')].filter((e) => e.offsetParent).map((e) => Math.round((e.getBoundingClientRect().top + e.offsetHeight / 2) / 20))).size")).toBeLessThanOrEqual(2);
});

test("redraws the sample card in the chosen language, but never words you changed", async () => {
  await js("localStorage.clear()");
  await open(`${server.url.href}?lang=en`);
  await js(`document.querySelector('#lang').click()`);
  expect(await text(".front p")).toBe(await js<string>("WORDS.hu.sample.title"));
  expect(await js("document.querySelector('#host').value")).toBe(await js<string>("WORDS.hu.sample.host"));
  expect(await text(".back .when")).toContain("március 12., péntek");
  expect(await js("document.querySelector('[data-key=\"p-cobalt\"]').ariaLabel")).toBe(await js<string>("WORDS.hu.papers.cobalt"));
  expect(await text('[data-key="d-rings"]')).toBe(await js<string>("WORDS.hu.drawings.rings"));
  expect(await text("#facts")).toMatch(/\d+,\d KB/);
  await type("title", "Saját cím");
  await js(`document.querySelector('#lang').click()`);
  expect(await text(".front p")).toBe("Saját cím");
  expect(await js("document.querySelector('#host').value")).toBe(await js<string>("WORDS.hu.sample.host"));
  expect(await text("#facts")).toMatch(/\d+\.\d KB/);
});

test("switches language in a saved copy too", async () => {
  await js("localStorage.clear()");
  await open(`${server.url.href}?lang=hu`);
  await js(`URL.createObjectURL = (blob) => { window.saved = blob.text(); return "#top"; }`);
  await js(`document.querySelector('[data-do="save"]').click()`);
  const saved = await js<string>("window.saved");
  const other = Bun.serve({ port: 0, fetch: () => new Response(saved, { headers: { "content-type": "text/html" } }) });
  await open(`${other.url.href}?lang=en`);
  expect(await text(".front p")).toBe(await js<string>("WORDS.en.sample.title"));
  await js(`document.querySelector('#lang').click()`);
  expect(await text(".front p")).toBe(await js<string>("WORDS.hu.sample.title"));
  await js("localStorage.clear()");
  await open(`${server.url.href}?lang=en`);
  other.stop(true);
});

test("switches theme and logs no errors", async () => {
  const background = "getComputedStyle(document.body).backgroundColor";
  const before = await js(background);
  await js(`document.querySelector('[data-do="theme"]').click()`);
  expect(await js(background)).not.toBe(before as string);
  expect(logs).toEqual([]);
});
