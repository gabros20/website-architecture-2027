// bun run budget: what the first page load costs, compressed, against the limits in package.json → config.budget.
// With config.budget.server (a script that starts the site) it reads the pages of config.pages from that server.
// Counts the scripts, module preloads and stylesheets each HTML page names. Lazy chunks are not a first load.
import { join } from "node:path";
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

const pages = running ? (config.pages ?? []) : [...new Bun.Glob("**/*.html").scanSync(join(root, dist))].sort();
const worst = { html: 0, css: 0, js: 0 };
const over: string[] = [];
for (const path of pages) {
  const html = await page(path);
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
