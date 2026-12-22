// bun run budget: what the first page load costs, compressed, against the limits in package.json → config.budget.
// Counts the scripts, module preloads and stylesheets each HTML page names. Lazy chunks are not a first load.
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: { budget: { dist: string; limits: Record<"html" | "css" | "js", number> } };
};
const { dist, limits } = config.budget;
const size = (text: string) =>
  brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length / 1024;

const pages = [...new Bun.Glob("**/*.html").scanSync(join(root, dist))].sort();
const worst = { html: 0, css: 0, js: 0 };
const over: string[] = [];
for (const page of pages) {
  const html = await Bun.file(join(root, dist, page)).text();
  const urls = { css: new Set<string>(), js: new Set<string>() };
  let [css, js] = ["", ""];
  new HTMLRewriter()
    .on("script[src]", { element: (e) => void urls.js.add(e.getAttribute("src")!) })
    .on("link[rel=modulepreload]", { element: (e) => void urls.js.add(e.getAttribute("href")!) })
    .on("link[rel=stylesheet]", { element: (e) => void urls.css.add(e.getAttribute("href")!) })
    .transform(html);
  for (const u of urls.css) if (u.startsWith("/")) css += await Bun.file(join(root, dist, u)).text();
  for (const u of urls.js) if (u.startsWith("/")) js += await Bun.file(join(root, dist, u)).text();
  const cost = { html: size(html), css: size(css), js: size(js) };
  for (const k of ["html", "css", "js"] as const) {
    worst[k] = Math.max(worst[k], cost[k]);
    if (cost[k] > limits[k]) over.push(`${page}: ${k} ${cost[k].toFixed(1)} KB, limit ${limits[k]} KB`);
  }
}
if (!pages.length) over.push(`no pages in ${dist}. Run: bun run build`);
for (const o of over) console.error(`✖ ${o}`);
if (over.length) process.exit(1);
console.log(
  `✔ budget: ${pages.length} pages. Heaviest: ${Object.entries(worst)
    .map(([k, v]) => `${k} ${v.toFixed(1)}/${limits[k as "js"]} KB`)
    .join(", ")}`,
);
