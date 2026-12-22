// bun run budget: what the first page load costs, compressed, against the limits in package.json → config.budget.
// With config.budget.server (a script that starts the site) it reads the pages of config.pages from that server.
// Counts the stylesheets and scripts each page names, Astro islands included, and everything those scripts import.
// What a script loads later with import() is not a first load.
import { dirname, join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: {
    port?: number;
    pages?: string[];
    budget: { dist: string; server?: string; limits: Record<"html" | "css" | "js", number> };
  };
};
const { dist, server, limits } = config.budget;
const port = String((config.port ?? 4400) + 100);
const running = server
  ? Bun.spawn([process.execPath, "run", server], { cwd: root, env: { ...process.env, PORT: port }, stdout: "ignore" })
  : undefined;

async function page(path: string): Promise<string> {
  if (!running) return Bun.file(join(root, dist, path)).text();
  for (let tries = 0; tries < 100; tries++) {
    const answer = await fetch(`http://localhost:${port}${path}`).catch(() => undefined);
    if (answer?.ok) return answer.text();
    await Bun.sleep(100);
  }
  throw new Error(`${path} did not answer within 10 seconds`);
}
const size = (text: string) =>
  brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length / 1024;

const transpiler = new Bun.Transpiler({ loader: "js" });
const sizes = new Map<string, number>();

/** Adds a file, and for scripts everything it imports, to `found`. Remembers each file's compressed size. */
async function collect(url: string, found: Set<string>): Promise<void> {
  if (!url.startsWith("/") || found.has(url)) return;
  found.add(url);
  const text = await Bun.file(join(root, dist, url)).text();
  if (!sizes.has(url)) sizes.set(url, size(text));
  if (!url.endsWith(".js")) return;
  for (const { kind, path } of transpiler.scanImports(text))
    if (kind === "import-statement") await collect(path.startsWith(".") ? join(dirname(url), path) : path, found);
}

const pages = running ? (config.pages ?? []) : [...new Bun.Glob("**/*.html").scanSync(join(root, dist))].sort();
const worst = { html: 0, css: 0, js: 0 };
const over: string[] = [];
for (const path of pages) {
  const html = await page(path);
  const urls = { css: new Set<string>(), js: new Set<string>() };
  new HTMLRewriter()
    .on("script[src]", { element: (e) => void urls.js.add(e.getAttribute("src")!) })
    .on("link[rel=modulepreload]", { element: (e) => void urls.js.add(e.getAttribute("href")!) })
    .on("astro-island", {
      element: (e) => {
        for (const name of ["component-url", "renderer-url", "before-hydration-url"])
          if (e.hasAttribute(name)) urls.js.add(e.getAttribute(name)!);
      },
    })
    .on("link[rel=stylesheet]", { element: (e) => void urls.css.add(e.getAttribute("href")!) })
    .transform(html);
  const total = async (named: Set<string>) => {
    const found = new Set<string>();
    for (const url of named) await collect(url, found);
    return [...found].reduce((sum, url) => sum + sizes.get(url)!, 0);
  };
  const cost = { html: size(html), css: await total(urls.css), js: await total(urls.js) };
  for (const k of ["html", "css", "js"] as const) {
    worst[k] = Math.max(worst[k], cost[k]);
    if (cost[k] > limits[k]) over.push(`${path}: ${k} ${cost[k].toFixed(1)} KB, limit ${limits[k]} KB`);
  }
}
if (!pages.length) over.push(`no pages in ${dist}. Run: bun run build`);
running?.kill();
for (const o of over) console.error(`✖ ${o}`);
if (over.length) process.exit(1);
console.log(
  `✔ budget: ${pages.length} pages. Heaviest: ${Object.entries(worst)
    .map(([k, v]) => `${k} ${v.toFixed(1)}/${limits[k as "js"]} KB`)
    .join(", ")}`,
);
