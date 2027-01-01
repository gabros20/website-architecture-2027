// The rules of the page, checked on the source, and the page itself, checked in a real browser (Bun.WebView:
// WebKit on macOS, the installed Chrome on Linux). Both run in about a second.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import pkg from "../package.json";
import { en } from "../words/en.ts";
import { hu } from "../words/hu.ts";

const site = join(import.meta.dirname, "../public");
const LANGUAGES = [
  { lang: "en", words: en, path: "/", base: "", file: "index.html", other: "hu", otherPath: "/hu" },
  { lang: "hu", words: hu, path: "/hu", base: "/hu", file: "hu/index.html", other: "en", otherPath: "/" },
];
const sources = Object.fromEntries(await Promise.all(LANGUAGES.map(async (l) => [l.lang, await Bun.file(join(site, l.file)).text()] as const)));

/** Every text in a words object, with the path of its key. */
const leaves = (value: unknown, key = ""): [string, string][] =>
  typeof value === "string" ? [[key, value]] : Object.entries(value as object).flatMap(([k, v]) => leaves(v, `${key}.${k}`));

test("both languages have the same words, and none is empty", () => {
  expect(leaves(hu).map(([key]) => key)).toEqual(leaves(en).map(([key]) => key));
  for (const [, text] of [...leaves(en), ...leaves(hu)]) expect(text.trim()).not.toBe("");
});

test("no English sentence is left on the Hungarian page", () => {
  const page = sources.hu!.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
  const hungarian = new Map(leaves(hu));
  const left = leaves(en)
    .filter(([key, text]) => text.includes(" ") && text !== hungarian.get(key))
    .flatMap(([, text]) => text.split(/\{\w+\}/))
    .filter((piece) => piece.trim().includes(" ") && page.includes(piece.trim()));
  expect(left).toEqual([]);
});

for (const { lang, path, file, other, otherPath } of LANGUAGES) {
  const source = sources[lang]!;

  test(`${lang}: is one complete document, and only its pictures are files of their own`, () => {
    expect(source).toStartWith("<!DOCTYPE html>");
    expect(source).toContain(`<html lang="${lang}">`);
    for (const need of [/<title>.{5,70}<\/title>/, /name="viewport"/, /name="description" content=".{50,170}"/, /rel="icon"/])
      expect(source).toMatch(need);
    // Nothing loads from another file or host: no src, stylesheet, import or fetch.
    const loads = [...source.matchAll(/<(?:script|img|iframe|video|audio|source)[^>]*\ssrc="([^"]*)"|<link[^>]*rel="(?:stylesheet|preload)"|@import|\bfetch\(|import\(/g)];
    expect(loads.filter((m) => !m[1]?.startsWith("/shots/")).map((m) => m[0])).toEqual([]);
    for (const [, shot] of source.matchAll(/src="(\/shots\/[^"]+)"/g)) expect(existsSync(join(site, shot!))).toBe(true);
  });

  test(`${lang}: names both languages for search engines and links to the other one`, () => {
    const origin = pkg.config.origin;
    expect(source).toContain(`<link rel="canonical" href="${origin}${path}">`);
    for (const [code, to] of [["en", "/"], ["hu", "/hu"], ["x-default", "/"]])
      expect(source).toContain(`<link rel="alternate" hreflang="${code}" href="${origin}${to}">`);
    expect(source).toContain(`<a class="button quiet" href="${otherPath}" hreflang="${other}" lang="${other}">`);
  });

  test(`${lang}: stays small and safe`, () => {
    expect(Bun.gzipSync(source).length / 1024).toBeLessThan(40);
    expect(source).not.toMatch(/\b(?:alert|confirm|prompt|eval)\(|new Function|\son[a-z]+="/);
  });
}

// A browser from here on. The strict policy from _headers is applied, so a blocked script fails a test.
const headers = await Bun.file(join(import.meta.dirname, "../public/_headers")).text();
const csp = headers.match(/Content-Security-Policy: (.*)/)![1]!;
const server = Bun.serve({
  port: 0,
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/shots/")) return new Response(Bun.file(join(site, pathname)));
    const source = pathname === "/hu" ? sources.hu : pathname === "/" ? sources.en : undefined;
    if (!source) return new Response("Not found", { status: 404 });
    return new Response(source, { headers: { "content-type": "text/html", "content-security-policy": csp } });
  },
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

test("every short address leads somewhere, in the language of its page", () => {
  const moved: Record<string, string> = pkg.config.hosting.redirects;
  for (const { lang, base } of LANGUAGES) {
    const links = [...sources[lang]!.matchAll(new RegExp(`href="(${base}/[\\w-]+)"(?! hreflang)`, "g"))].map((m) => m[1]!);
    expect(new Set(links).size).toBe(10);
    for (const link of links) {
      // The one demo that is a page of this site.
      if (link.endsWith("/agent-service")) {
        expect(existsSync(join(site, `${link}.html`))).toBe(true);
        continue;
      }
      expect(moved[link]).toStartWith("https://");
      if (lang === "hu") expect(moved[link]).toMatch(/\/hu\/?$|\?lang=hu$/);
    }
  }
});

test("/hu is the Hungarian index, and the old addresses of the Astro demo still work", () => {
  const moved: Record<string, string> = pkg.config.hosting.redirects;
  const astro = new URL(moved["/astro"]!).origin;
  // A wildcard right under /hu would catch /hu/ itself, so the old sections are named one by one.
  for (const taken of ["/hu", "/hu/", "/hu/*"]) expect(moved[taken]).toBeUndefined();
  // These two sections became the ladder, and their pages are gone.
  for (const [old, now] of [["/hu/munkak", "/hu/letra/"], ["/en/work", "/en/ladder/"]] as const)
    for (const from of [old, `${old}/*`]) expect(moved[from]).toBe(`${astro}${now}`);
  const order = Object.keys(moved);
  expect(order.indexOf("/en/work/*")).toBeLessThan(order.indexOf("/en/*"));
  for (const section of ["letra", "effektek", "mukodes", "meresek", "kapcsolat"]) {
    expect(moved[`/hu/${section}`]).toBe(`${astro}/hu/${section}/`);
    expect(moved[`/hu/${section}/*`]).toBe(`${astro}/hu/${section}/*`);
  }
  for (const old of ["/en", "/en/*"]) expect(moved[old]).toStartWith(astro);
});

for (const { lang, words, path, other, otherPath } of LANGUAGES)
  describe(lang, () => {
    const address = new URL(path, server.url).href;
    beforeAll(() => open(address));

    test(`${lang}: the switch leads to the same page in the other language`, async () => {
      await js(`document.querySelector('a[hreflang="${other}"]').click()`);
      for (let i = 0; i < 100 && (await js("document.documentElement.lang").catch(() => "")) !== other; i++) await Bun.sleep(50);
      expect(await js("document.documentElement.lang")).toBe(other);
      expect(await js("location.pathname")).toBe(otherPath);
      await open(address);
    });

    test(`${lang}: picks the smallest template for what you need`, async () => {
      // Two templates share step 5. The first one is the one we recommend.
      const names = await js<string[]>("[0, 1, 2, 3, 4, 5, 6, 7, 8].map((step) => document.querySelector(`[data-step=\"${step}\"]`).dataset.name)");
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
        [["chat"], [6]],
        [["chat", "login", "data"], [6]],
        [["chat", "agent"], [7]],
        [["content", "agent"], [2, 7]],
        [["service"], [8]],
        [["agent", "service"], [8]],
        [["content", "service"], [2, 8]],
        [["login", "data", "service"], [5, 8]],
      ];
      for (const [needs, steps] of cases) {
        await js(`state.set({ needs: ${JSON.stringify(needs)} })`);
        expect(await js("document.querySelector('#answer h3').textContent")).toBe(steps.map((step) => names[step]).join(words.choose.and));
        expect(await js("document.querySelector('#command').textContent.split('\\n').length")).toBe(steps.length);
      }
      await js("state.set({ needs: [] })");
    });

    test(`${lang}: shows one example at a time, built from the bottom up, and all of them without a script`, async () => {
      const shown = () => js<string>("[...document.querySelectorAll('.recipe')].filter((el) => !el.hidden).map((el) => el.id).join()");
      expect(await shown()).toBe("salon");
      await js(`document.querySelector('[data-do="example"][data-id="desk"]').click()`);
      expect(await shown()).toBe("desk");
      expect(await js("[...document.querySelectorAll('[data-do=example][aria-pressed=true]')].map((el) => el.dataset.id).join()")).toBe("desk");
      expect(sources[lang]).not.toMatch(/class="recipe"[^>]*hidden/);
      // The template lies at the bottom, what a block stands on comes before the block, and yours is on top.
      const walls = await js<string[][]>("[...document.querySelectorAll('.wall')].map((wall) => [...wall.children].map((el) => el.className.replace(/^brick ?| tint$/g, '') || 'added'))");
      for (const wall of walls) expect(wall.join(" ")).toMatch(/^base( along)+( added)+( mine)+$/);
    });

    test(`${lang}: keeps the choice after a reload, and the focus on the button`, async () => {
      await js(`document.querySelector('[data-key="login"]').focus()`);
      await click("login");
      expect(await js("document.activeElement.dataset.key")).toBe("login");
      await open(address);
      expect(await js(`document.querySelector('[data-key="login"]').getAttribute("aria-pressed")`)).toBe("true");
      expect(await js("[...document.querySelectorAll('.demo.fits')].map((el) => el.id).join()")).toBe("react-app");
      // The choice is shared, so the other language shows it too.
      await open(new URL(otherPath, server.url).href);
      expect(await js("[...document.querySelectorAll('.demo.fits')].map((el) => el.id).join()")).toBe("react-app");
      await open(address);
    });

    test(`${lang}: escapes what it prints`, async () => {
      expect(await js("String(html`<b>${'<img onerror=x>'}</b>`)")).toBe("<b>&#60;img onerror=x&#62;</b>");
    });

    test(`${lang}: fits a phone, has names on every control and one main heading`, async () => {
      for (const width of [320, 360, 390, 1280]) {
        await view.resize(width, 844);
        expect(await js("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
      }
      expect(await js("document.querySelectorAll('h1').length")).toBe(1);
      expect(await js("[...document.querySelectorAll('button, a:not([aria-hidden])')].filter((e) => !(e.ariaLabel || e.textContent.trim())).length")).toBe(0);
      expect(await js("[...document.querySelectorAll('.button, .swatch, .input')].filter((e) => e.offsetHeight < 44).length")).toBe(0);
      expect(await js("[...document.querySelectorAll('.input')].filter((e) => !e.labels.length).length")).toBe(0);
    });

    test(`${lang}: switches theme and logs no errors`, async () => {
      const background = "getComputedStyle(document.body).backgroundColor";
      const before = await js(background);
      await js(`document.querySelector('[data-do="theme"]').click()`);
      expect(await js(background)).not.toBe(before as string);
      expect(logs).toEqual([]);
      await js("localStorage.clear()");
    });
  });
