// bun run demos: opens every demo the way it goes online, weighs its first page and takes its picture.
// Writes demos.json (what `bun run page` puts on the page) and public/shots/. The browser and the image tool come from
// the templates, so this project installs nothing for them. Run the setup of the templates once before.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

const root = join(import.meta.dirname, "../..");
const template = (id: string, path = "") => join(root, "templates", id, path);
const { chromium } = (await import(template("1-vite-vanilla", "node_modules/@playwright/test/index.mjs"))) as {
  chromium: { launch(): Promise<any> };
};
const { default: sharp } = (await import(template("2-astro-vanilla", "node_modules/sharp/dist/index.mjs"))) as {
  default: (input: Uint8Array) => any;
};

interface Demo {
  id: string;
  /** The folder a host serves, or the command that starts its server. */
  dist?: string;
  server?: string[];
  build?: string;
  first?: string;
  /** Where the picture is taken, and what is clicked before. */
  shot: { path: string; at: string; before?: (page: any) => Promise<unknown> };
}
const try_ = "section:has(> header h2:text-is('What can it do?'))";
const below = `${try_} > :nth-child(2)`;
const demos: Demo[] = [
  { id: "0-single-html", dist: "public", shot: { path: "/", at: below } },
  {
    id: "1-vite-vanilla",
    build: "bun run build",
    dist: "dist",
    shot: {
      path: "/booklet?pages=16",
      at: ".table-top",
      before: async (page) => {
        await page.getByRole("button", { name: "Sheet 2" }).click();
        await page.getByRole("slider", { name: /^Turn/ }).fill("2");
      },
    },
  },
  { id: "2-astro-vanilla", build: "node --run build", dist: "dist", first: "/en/", shot: { path: "/en/effects/", at: "#chair" } },
  { id: "3-astro-react-islands", build: "PUBLIC_SAMPLE_DATA=true bun run build", dist: "dist", shot: {
      path: "/plan",
      at: "main h1",
      before: async (page) => {
        for (const n of [1, 3, 5]) await page.getByRole("button", { name: /^Add/ }).nth(n - (n > 1 ? 1 : 0)).click();
      },
    } },
  { id: "4-react-spa", build: "VITE_SAMPLE_DATA=true bun run build", dist: "dist", shot: { path: "/", at: below } },
  { id: "5-tanstack-start-fullstack", build: "bun run build", server: ["bun", "run", "preview"], shot: { path: "/", at: below } },
];
const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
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

const env = { ...process.env, PATH: `${root}/node_modules/.bin:${process.env.PATH}`, PORT: String(PORT) };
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
const browser = await chromium.launch();
const kb = (bytes: number) => Math.round((bytes / 1024) * 10) / 10;

await Promise.all(
  todo.map(async (d) => {
    const running = d.server ? Bun.spawn(d.server, { cwd: template(d.id), env, stdout: "ignore", stderr: "ignore" }) : undefined;
    const folder = d.dist ? serve(template(d.id, d.dist)) : undefined;
    const origin = folder ? folder.url.origin : `http://localhost:${PORT}`;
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

      const camera = await browser.newPage({ viewport: { width: 1200, height: 900 }, colorScheme: "light", deviceScaleFactor: 1.5 });
      camera.setDefaultTimeout(8000);
      await camera.goto(origin + d.shot.path, { waitUntil: "networkidle" });
      await d.shot.before?.(camera);
      await camera.locator(d.shot.at).first().evaluate((el: any) => (globalThis as any).scrollTo({ top: el.getBoundingClientRect().top + (globalThis as any).scrollY - 24, behavior: "instant" }));
      await camera.waitForTimeout(1800);
      await sharp(await camera.screenshot()).resize(960).webp({ quality: 72 }).toFile(join(shots, `${d.id}.webp`));
      console.log(`✔ ${d.id}  ${result[d.id]!.js} KB, ${requests} requests`);
    } finally {
      running?.kill();
      await folder?.stop(true);
    }
  }),
);
await browser.close();
const sorted = Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
await Bun.write(file, `${JSON.stringify({ measured: new Date().toISOString().slice(0, 10), demos: sorted }, null, 2)}\n`);
process.exit(0);
