// bun run demos: opens every demo the way it goes online, weighs its first page and takes its picture.
// Writes demos.json (what `bun run page` puts on the page) and public/shots/, one picture for each language. The browser and the image tool come from
// the templates, so this project installs nothing for them. Run the setup of the templates once before.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

const root = join(import.meta.dirname, "../..");
const template = (id: string, path = "") => join(root, "templates", id, path);
const { chromium } = (await import(template("1-vite-vanilla", "node_modules/@playwright/test/index.mjs"))) as {
  chromium: { launch(options: { channel?: string }): Promise<any>; executablePath(): string };
};
const { default: sharp } = (await import(template("3-astro-react-islands", "node_modules/sharp/dist/index.mjs"))) as {
  default: (input: Uint8Array) => any;
};

interface Demo {
  id: string;
  /** The folder a host serves, or the command that starts its server. */
  dist?: string;
  server?: string[];
  build?: string;
  first?: string;
  /** Where the picture is taken in each language, and what is clicked before. */
  shot: { en: string; hu: string; at: string; before?: (page: any) => Promise<unknown> };
}
const try_ = "section:has(> header h2:text-matches('^(What can it do|Mit tud)[?]$'))";
const below = `${try_} > :nth-child(2)`;
const demos: Demo[] = [
  { id: "0-single-html", dist: "public", shot: { en: "/", hu: "/?lang=hu", at: below } },
  {
    id: "1-vite-vanilla",
    build: "bun run build",
    dist: "dist",
    shot: {
      en: "/booklet?pages=16",
      hu: "/hu/booklet?pages=16",
      at: ".table-top",
      before: async (page) => {
        await page.locator(".sheet button").nth(1).click();
        await page.locator("#open").fill("2");
      },
    },
  },
  { id: "2-astro-vanilla", build: "node --run build", dist: "dist", first: "/en/", shot: { en: "/en/effects/", hu: "/hu/effektek/", at: "#chair" } },
  { id: "3-astro-react-islands", build: "PUBLIC_SAMPLE_DATA=true bun run build", dist: "dist", shot: {
      en: "/plan",
      hu: "/hu/plan",
      at: "main h1",
      before: async (page) => {
        // A part wakes up when it comes into view, and its button can't be pressed before.
        for (const n of [1, 2, 4]) {
          const button = page.locator(".tool button").nth(n);
          await button.scrollIntoViewIfNeeded();
          await button.click();
        }
      },
    } },
  { id: "4-react-spa", build: "VITE_SAMPLE_DATA=true bun run build", dist: "dist", shot: { en: "/", hu: "/?lang=hu", at: below } },
  { id: "5-tanstack-start-fullstack", build: "bun run build", server: ["bun", "run", "preview"], shot: { en: "/", hu: "/hu", at: below } },
  { id: "5-nextjs-fullstack", build: "bun run build", server: ["bun", "run", "preview"], shot: { en: "/", hu: "/hu", at: below } },
  { id: "6-ai-chat", build: "bun run build", server: ["bun", "run", "preview"], shot: { en: "/", hu: "/hu", at: ".planner" } },
  { id: "7-ai-agents", build: "bun run build", server: ["bun", "run", "preview"], shot: { en: "/", hu: "/hu", at: ".plug" } },
  // It has no pages of its own, so its demo is a page of this index.
  { id: "8-agent-service", dist: "../../site/public", first: "/agent-service", shot: { en: "/agent-service", hu: "/hu/agent-service", at: "#player" } },
];
const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
/** The first one. Each demo with a server gets its own. */
const PORT = 4440;

/** Serves a built folder like a host: clean addresses, then index.html for an app or 404. */
function serve(dir: string) {
  return Bun.serve({
    port: 0,
    async fetch(request) {
      const path = decodeURI(new URL(request.url).pathname).replace(/\/$/, "");
      for (const name of [path, `${path}.html`, `${path}/index.html`, "/index.html"]) {
        const file = Bun.file(join(dir, name));
        if (name && (await file.exists())) return new Response(file);
      }
      return new Response("Not found", { status: 404 });
    },
  });
}

const env = { ...process.env, PATH: `${root}/node_modules/.bin:${process.env.PATH}`, };
const todo = demos.filter((d) => !only.length || only.some((o) => d.id.includes(o)));
if (!process.argv.includes("--built"))
  for (const d of todo.filter((d) => d.build)) {
    const p = Bun.spawnSync(["sh", "-c", d.build!], { cwd: template(d.id), env });
    if (p.exitCode) throw new Error(`${d.id} does not build:\n${p.stdout}${p.stderr}`);
  }

const file = Bun.file(join(import.meta.dirname, "../demos.json"));
const result: Record<string, { js: number; requests: number }> = (await file.exists()) ? (await file.json()).demos : {};
const shots = join(import.meta.dirname, "../public/shots");
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : "chrome" });
const kb = (bytes: number) => Math.round((bytes / 1024) * 10) / 10;

await Promise.all(
  todo.map(async (d) => {
    const port = PORT + demos.indexOf(d);
    const running = d.server ? Bun.spawn(d.server, { cwd: template(d.id), env: { ...env, PORT: String(port) }, stdout: "ignore", stderr: "ignore" }) : undefined;
    const folder = d.dist ? serve(template(d.id, d.dist)) : undefined;
    const origin = folder ? folder.url.origin : `http://localhost:${port}`;
    try {
      for (let i = 0; running && i < 60 && !(await fetch(origin).catch(() => undefined))?.ok; i++) await Bun.sleep(250);
      // Weight: every script of the first page until the network is quiet, nothing scrolled or clicked.
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
      const scripts = new Map<string, number>();
      let requests = 0;
      page.on("response", async (r: any) => {
        requests++;
        if (r.request().resourceType() === "script" && r.ok()) scripts.set(r.url(), brotliCompressSync(await r.body()).length);
      });
      await page.goto(origin + (d.first ?? "/"), { waitUntil: "networkidle" });
      const inline: string[] = await page.locator("script:not([src]):not([type*=json])").allTextContents();
      const js = [...scripts.values()].reduce((a, b) => a + b, 0) + (inline.length ? brotliCompressSync(inline.join("\n")).length : 0);
      result[d.id] = { js: kb(js), requests };
      await page.close();

      for (const lang of ["en", "hu"] as const) {
        const camera = await browser.newPage({ viewport: { width: 1200, height: 900 }, colorScheme: "light", deviceScaleFactor: 1.5 });
        camera.setDefaultTimeout(8000);
        await camera.goto(origin + d.shot[lang], { waitUntil: "networkidle" });
        await d.shot.before?.(camera);
        await camera.locator(d.shot.at).first().evaluate((el: any) => (globalThis as any).scrollTo({ top: el.getBoundingClientRect().top + (globalThis as any).scrollY - 24, behavior: "instant" }));
        await camera.waitForTimeout(1800);
        await sharp(await camera.screenshot()).resize(960).webp({ quality: 72 }).toFile(join(shots, `${d.id}.${lang}.webp`));
        await camera.close();
      }
      console.log(`✔ ${d.id}  ${result[d.id]!.js} KB, ${requests} requests`);
    } finally {
      running?.kill();
      await folder?.stop(true);
    }
  }),
);
await browser.close();
const sorted = Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
await Bun.write(file, `${JSON.stringify({ measured: new Date().toLocaleDateString("sv-SE"), demos: sorted }, null, 2)}\n`);
process.exit(0);
