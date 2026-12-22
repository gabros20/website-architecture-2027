// bun run bench: the booklet planner of 1-vite-vanilla as it is and with React. Proves that both do the same, then
// weighs the JavaScript of the planner. Both are built by the same Vite. The theme button is left out of both.
// Writes results.json, which the page quotes.
import { existsSync } from "node:fs";
import { arch, cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";
import { fill } from "../../templates/1-vite-vanilla/scripts/pages.ts";
import { words } from "../../templates/1-vite-vanilla/src/words/index.ts";

const here = import.meta.dirname;
const template = join(here, "../../templates/1-vite-vanilla");
// Vite and the browser come from the template, so this folder only adds React.
const { chromium } = (await import(join(template, "node_modules/@playwright/test/index.mjs"))) as typeof import("@playwright/test");
const { build } = (await import(join(template, "node_modules/vite/dist/node/index.js"))) as typeof import("vite");
const outDir = join(tmpdir(), `bench-vite-react-${process.pid}`);
const partial = await Bun.file(join(template, "src/partials/booklet.html")).text();
/** Neither script carries the words. One finds them in its HTML, the other in an attribute. */
const wordsFor = (lang: "en" | "hu") => JSON.stringify(Object.fromEntries(Object.entries(words[lang]).filter(([key]) => key.startsWith("booklet.")).map(([key, word]) => [key.slice(8), word])));

const scripts: Record<string, string> = {};
for (const [name, root, input] of [
  ["plain", template, join(template, "src/elements/site-booklet.ts")],
  ["react", here, join(here, "app.tsx")],
] as const) {
  const made = await build({ root, configFile: false, logLevel: "error", build: { outDir: join(outDir, name), write: false, modulePreload: { polyfill: false }, rolldownOptions: { input } } });
  const chunks = (Array.isArray(made) ? made : [made]).flatMap((m) => ("output" in m ? m.output : [])).filter((o) => o.type === "chunk");
  if (chunks.length !== 1) throw new Error(`${name} has ${chunks.length} chunks`);
  scripts[name] = chunks[0]!.code;
}

const server = Bun.serve({
  port: 0,
  fetch: (r) => {
    const url = new URL(r.url);
    const name = url.pathname.slice(1);
    const lang = url.searchParams.get("lang") === "hu" ? "hu" : "en";
    if (name.endsWith(".js")) return new Response(scripts[name.slice(0, -3)], { headers: { "content-type": "text/javascript" } });
    // React fills the element itself, so it starts empty.
    const body = name === "react" ? `<site-booklet data-words="${Bun.escapeHTML(wordsFor(lang))}"></site-booklet>` : fill(partial, lang);
    return new Response(`<!doctype html><html lang="${lang}"><title>x</title><body>${body}<script type="module" src="/${name}.js"></script>`, { headers: { "content-type": "text/html; charset=utf-8" } });
  },
});

const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : "chrome" });
/** The same clicks on both. What is on the page after each of them has to be the same. */
async function behaves(name: string, lang: "en" | "hu") {
  const w = words[lang];
  const tab = await browser.newPage();
  const errors: string[] = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.goto(`${server.url.href}${name}?lang=${lang}`);
  const seen: string[] = [];
  const look = async () =>
    seen.push(
      await tab.evaluate(() =>
        JSON.stringify([
          document.querySelector("site-booklet")!.textContent!.replace(/\s+/g, ""),
          [...document.querySelectorAll(".leaf, .face, .sheet, .book")].map((e) => [...e.classList].toSorted().join(" ")),
          [...document.querySelectorAll("svg")].map((e) => e.getAttribute("aria-label")),
          location.search,
        ]),
      ),
    );
  await tab.getByRole("slider", { name: new RegExp(`^${w["booklet.pages"]}`) }).fill("22");
  await look();
  await tab.getByRole("slider", { name: new RegExp(`^${w["booklet.open"]}`) }).fill("5");
  await tab.getByRole("button", { name: w["booklet.sheet"].replace("{n}", "3") }).click();
  await look();
  await tab.getByLabel(w["booklet.paper"]).selectOption("a3");
  await tab.getByRole("slider", { name: new RegExp(`^${w["booklet.pages"]}`) }).fill("9");
  await look();
  await tab.close();
  if (errors.length) throw new Error(`${name}: ${errors.join(", ")}`);
  return seen;
}
const [a, b] = await Promise.all(["plain", "react"].map(async (name) => [...(await behaves(name, "en")), ...(await behaves(name, "hu"))]));
await browser.close();
server.stop(true);
for (const [i, step] of a!.entries())
  if (step !== b![i]) {
    console.error(`✖ they differ after step ${i + 1}\n${step.slice(0, 600)}\n${b![i]!.slice(0, 600)}`);
    process.exit(1);
  }
console.log("✔ both planners do the same");

const kb = (s: string) => +(brotliCompressSync(s).length / 1024).toFixed(1);
const version = async (name: string, at = template) => (await Bun.file(join(at, "node_modules", name, "package.json")).json()).version;
const lines = async (file: string) => (await Bun.file(file).text()).split("\n").filter((l) => l.trim() && !/^\s*(\/\/|\/?\*)/.test(l)).length;
const result = {
  date: new Date().toLocaleDateString("sv-SE"),
  machine: `${cpus()[0]!.model}, ${arch()}, ${process.platform}`,
  versions: { vite: await version("vite"), react: await version("react", here) },
  js: { plain: kb(scripts.plain!), react: kb(scripts.react!) },
  lines: { plain: (await lines(join(template, "src/elements/site-booklet.ts"))) + (await lines(join(template, "src/partials/booklet.html"))), react: await lines(join(here, "app.tsx")) },
};
await Bun.write(join(here, "results.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(result);
