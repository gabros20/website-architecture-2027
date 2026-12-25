// bun run budget: what the first page load costs, compressed, against the limits in package.json → config.budget.
// With config.budget.server (a script that starts the site) it reads the pages of config.pages, and their files, from
// that server.
// Counts the stylesheets and scripts each page names, Astro islands included, and everything those scripts import.
// What a script loads later with import(), such as the next screen, is not a first load. `later` is the limit for one of
// those: the file and what it needs, without what the page already has. A big one that few people need, such as a reader
// for PDF, gets a limit of its own in config.budget.apart, by the beginning of its name: { "pdfjs": 360 }.
import { basename, dirname, join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: {
    port?: number;
    pages?: string[];
    budget: {
      dist?: string;
      server?: string;
      limits: Record<"html" | "css" | "js", number> & { later?: number };
      apart?: Record<string, number>;
    };
  };
};
const { dist = "", server, limits, apart = {} } = config.budget;
const port = String(Number(process.env.PORT ?? config.port ?? 4400) + 100);
const running = server
  ? Bun.spawn([process.execPath, "run", server], {
      cwd: root,
      env: { ...process.env, PORT: port },
      stdout: "ignore",
    })
  : undefined;
process.on("exit", () => running?.kill()); // also after a crash

/** The text of a page or of a file it names. */
async function read(path: string): Promise<string> {
  if (!running) return Bun.file(join(root, dist, path)).text();
  for (let tries = 0; tries < 100; tries++) {
    // Without this, a server left over from another run would be weighed.
    if (running.exitCode !== null) throw new Error(`The server stopped. Is port ${port} in use?`);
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
const opens = new Map<string, string[]>();

/** Adds a file, and for scripts everything it imports, to `found`. Remembers its compressed size and what it opens later. */
async function collect(url: string, found: Set<string>): Promise<void> {
  if (!url.startsWith("/") || found.has(url)) return;
  found.add(url);
  const text = await read(url);
  if (!sizes.has(url)) sizes.set(url, size(text));
  if (!url.endsWith(".js")) return;
  const later: string[] = [];
  for (const { kind, path } of transpiler.scanImports(text)) {
    const file = path.startsWith(".") ? join(dirname(url), path) : path;
    if (kind === "import-statement") await collect(file, found);
    else if (kind === "dynamic-import" && file.startsWith("/")) later.push(file);
  }
  opens.set(url, later);
}
const sum = (files: Iterable<string>) => [...files].reduce((all, url) => all + sizes.get(url)!, 0);

/** What opens later from these files, or from something that opened later itself. */
async function openLater(first: Set<string>) {
  const all: { url: string; kb: number; own: number | undefined }[] = [];
  const seen = new Set<string>();
  const queue = [...first];
  for (const from of queue)
    for (const url of opens.get(from) ?? []) {
      if (seen.has(url) || first.has(url)) continue;
      seen.add(url);
      const found = new Set(first);
      await collect(url, found);
      const added = [...found].filter((file) => !first.has(file));
      queue.push(...added);
      const name = Object.keys(apart).find((start) => basename(url).startsWith(start));
      all.push({
        url,
        kb: sum(added),
        own: name === undefined ? undefined : apart[name],
      });
    }
  return all;
}

const pages = running ? (config.pages ?? []) : [...new Bun.Glob("**/*.html").scanSync(join(root, dist))].sort();
const worst = { html: 0, css: 0, js: 0, later: 0 };
const over: string[] = [];
for (const path of pages) {
  const html = await read(path);
  const urls = { css: new Set<string>(), js: new Set<string>() };
  new HTMLRewriter()
    // A browser from the last ten years skips nomodule scripts.
    .on("script[src]:not([nomodule])", {
      element: (e) => void urls.js.add(e.getAttribute("src")!),
    })
    .on("link[rel=modulepreload]", {
      element: (e) => void urls.js.add(e.getAttribute("href")!),
    })
    .on("astro-island", {
      element: (e) => {
        for (const name of ["component-url", "renderer-url", "before-hydration-url"])
          if (e.hasAttribute(name)) urls.js.add(e.getAttribute(name)!);
      },
    })
    .on("link[rel=stylesheet]", {
      element: (e) => void urls.css.add(e.getAttribute("href")!),
    })
    .transform(html);
  const total = async (named: Set<string>) => {
    const found = new Set<string>();
    for (const url of named) await collect(url, found);
    return found;
  };
  const scripts = await total(urls.js);
  const cost = {
    html: size(html),
    css: sum(await total(urls.css)),
    js: sum(scripts),
  };
  for (const { url, kb, own } of await openLater(scripts)) {
    if (own === undefined) worst.later = Math.max(worst.later, kb);
    const limit = own ?? limits.later ?? Infinity;
    if (kb > limit) over.push(`${path} → ${url}: later ${kb.toFixed(1)} KB, limit ${limit} KB`);
  }
  for (const k of ["html", "css", "js"] as const) {
    worst[k] = Math.max(worst[k], cost[k]);
    if (cost[k] > limits[k]) over.push(`${path}: ${k} ${cost[k].toFixed(1)} KB, limit ${limits[k]} KB`);
  }
}
if (!pages.length) over.push(`no pages in ${dist || "config.pages"}. Run: bun run build`);
// Between here and the server is `bun run`, and on a busy computer a signal can get lost there. So this asks until the
// server is gone, or it would wait for it for ever.
for (let gone = !running; !gone;) {
  running!.kill();
  gone = await Promise.race([running!.exited.then(() => true), Bun.sleep(1_000).then(() => false)]);
}
for (const o of over) console.error(`✖ ${o}`);
if (over.length) process.exit(1);
console.log(
  `✔ budget: ${pages.length} pages. Heaviest: ${Object.entries(worst)
    .filter(([k]) => k in limits)
    .map(([k, v]) => `${k} ${v.toFixed(1)}/${limits[k as "js"]} KB`)
    .join(", ")}`,
);
