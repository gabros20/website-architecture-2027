// The page about the agent service, in a real browser: the recording it plays is the one from bench/.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import swarm from "../../bench/agent-swarm/results.json";
import pkg from "../package.json";
import { service as en } from "../words/service.en.ts";
import { service as hu } from "../words/service.hu.ts";

const site = join(import.meta.dirname, "../public");
const LANGUAGES = [
  { lang: "en", words: en, path: "/agent-service", other: "/hu/agent-service" },
  { lang: "hu", words: hu, path: "/hu/agent-service", other: "/agent-service" },
];
const page = (path: string) => Bun.file(join(site, `${path}.html`)).text();
const sources = Object.fromEntries(await Promise.all(LANGUAGES.map(async (l) => [l.lang, await page(l.path)] as const)));
const leaves = (value: unknown, key = ""): [string, string][] =>
  typeof value === "string" ? [[key, value]] : Object.entries(value as object).flatMap(([k, v]) => leaves(v, `${key}.${k}`));

test("both languages have the same words, none is empty, and no English one is left on the Hungarian page", () => {
  expect(leaves(hu).map(([key]) => key)).toEqual(leaves(en).map(([key]) => key));
  expect(hu.safe.list.map(([, name]) => name)).toEqual(en.safe.list.map(([, name]) => name));
  for (const [, text] of [...leaves(en), ...leaves(hu)]) expect(text.trim()).not.toBe("");
  const shown = sources.hu!.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
  const hungarian = new Map(leaves(hu));
  const left = leaves(en)
    .filter(([key, text]) => text.includes(" ") && text !== hungarian.get(key))
    .flatMap(([, text]) => text.split(/\{\w+\}/))
    .filter((piece) => piece.trim().includes(" ") && shown.includes(piece.trim()));
  expect(left).toEqual([]);
});

for (const { lang, words, path, other } of LANGUAGES)
  test(`${lang}: is one small document that names both languages`, () => {
    const source = sources[lang]!;
    expect(source).toContain(`<html lang="${lang}">`);
    expect(source).not.toMatch(/\{\{|\{(?:seconds|broken|date|all)\}/);
    expect(source).toMatch(/name="description" content=".{50,170}"/);
    expect(source).toContain(`<link rel="canonical" href="${pkg.config.origin}${path}">`);
    expect(source).toContain(`href="${other}" hreflang=`);
    expect(source).toContain(words.meta.title);
    expect([...source.matchAll(/<(?:script|img)[^>]*\ssrc=|<link[^>]*rel="stylesheet"|@import|\bfetch\(/g)]).toEqual([]);
    expect(Bun.gzipSync(source).length / 1024).toBeLessThan(20);
  });

const csp = (await Bun.file(join(site, "_headers")).text()).match(/Content-Security-Policy: (.*)/)![1]!;
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const file = Bun.file(join(site, `${new URL(request.url).pathname}.html`));
    return new Response(file, { headers: { "content-type": "text/html", "content-security-policy": csp } });
  },
});
const logs: string[] = [];
let view: Bun.WebView;
const js = <T>(code: string) => view.evaluate(code) as Promise<T>;
beforeAll(() => {
  view = new Bun.WebView({ width: 390, height: 844, console: (type: string, ...args: unknown[]) => void (type === "error" && logs.push(args.join(" "))) });
}, 30_000);
afterAll(() => {
  view.close();
  server.stop(true);
});

for (const { lang, path } of LANGUAGES)
  describe(lang, () => {
    beforeAll(async () => {
      await view.navigate(new URL(path, server.url).href);
      await js("new Promise((done) => (document.readyState === 'complete' ? done(1) : addEventListener('load', () => done(1))))");
    }, 30_000);
    const counts = () => js<number[]>("['finished', 'lost', 'twice'].map((id) => Number(document.getElementById(id).textContent))");

    test(`${lang}: every recording ends with each step finished once, and shows what broke off`, async () => {
      for (const [name, run] of Object.entries(swarm.runs)) {
        await js(`document.querySelector('[data-run="${name}"]').click()`);
        await js("stop(), move(run.end)");
        expect(await counts()).toEqual([swarm.tasks * swarm.steps, run.broken, 0]);
        expect(await js("document.querySelectorAll('.track b').length")).toBe(run.steps.length);
        expect(await js("document.querySelectorAll('.track .lost').length")).toBe(run.broken);
      }
    });

    test(`${lang}: the slider moves through the time, and the button plays and stops`, async () => {
      await js("(() => { const time = document.getElementById('time'); time.value = 0; time.dispatchEvent(new Event('input')); })()");
      expect(await counts()).toEqual([0, 0, 0]);
      await js("document.getElementById('play').click()");
      for (let i = 0; i < 100 && !(await js<boolean>("at > 0")); i++) await Bun.sleep(30);
      await js("document.getElementById('play').click()");
      const stopped = await js<number>("at");
      expect(stopped).toBeGreaterThan(0);
      await Bun.sleep(100);
      expect(await js<number>("at")).toBe(stopped);
    });

    test(`${lang}: fits a phone, has names on every control, one main heading and no errors`, async () => {
      for (const width of [320, 390, 1280]) {
        await view.resize(width, 844);
        expect(await js("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
      }
      expect(await js("document.querySelectorAll('h1').length")).toBe(1);
      expect(await js("[...document.querySelectorAll('button, a, input')].filter((e) => !(e.ariaLabel || e.textContent.trim())).length")).toBe(0);
      expect(await js("document.getElementById('lanes').ariaLabel.length")).toBeGreaterThan(50);
      expect(logs).toEqual([]);
    });
  });
