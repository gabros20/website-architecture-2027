// bun run.ts: the planner and a text page of 3-astro-react-islands, built with Astro and again with Next.js.
// Same React parts, styles, words and data: they are copied from the template first. Only the English pages count. Writes results.json.
// Every file is compressed by us in the same way. Photos are left out, they are the same on both sides.
import { chromium, type Page } from "@playwright/test";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

const here = import.meta.dirname;
const template = join(here, "../../templates/3-astro-react-islands");
const copy = join(here, "from-template");
rmSync(copy, { recursive: true, force: true });
mkdirSync(join(here, "public/photos"), { recursive: true });
for (const [from, to] of [
  ["src/features/plan", "plan"],
  ...["en.ts", "product.en.ts", "studio.en.ts", "format.ts"].map((file) => [`src/words/${file}`, `../words/${file}`] as const),
  ["src/styles", "."],
  ["src/data/tools.json", "tools.json"],
  ["src/assets/photos", "../public/photos"],
  ["public/theme.js", "../public/theme.js"],
  ["public/share.png", "../public/share.png"],
] as const)
  cpSync(join(template, from), join(copy, to), { recursive: true });

const build = (cwd: string, cmd: string[]) => {
  const start = performance.now();
  const r = Bun.spawnSync(cmd, { cwd, env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", ASTRO_TELEMETRY_DISABLED: "1" } });
  if (r.exitCode) throw new Error(`${cmd.join(" ")}\n${r.stdout}${r.stderr}`);
  return Math.round(performance.now() - start) / 1000;
};
build(template, ["node_modules/.bin/astro", "build"]);
build(here, ["node_modules/.bin/next", "build"]);

const serve = (dist: string) =>
  Bun.serve({
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      for (const name of [path, `${path}.html`]) {
        const file = Bun.file(join(dist, name));
        if (await file.exists()) return new Response(file);
      }
      return new Response("Not found", { status: 404 });
    },
  });
const apps = { Astro: serve(join(template, "dist")), "Next.js": serve(join(here, "out")) };
const kb = (n: number) => Math.round(n / 102.4) / 10;

const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : "chrome" });
async function measure(origin: string, path: string, use: (page: Page) => Promise<void>) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const got: Promise<{ kind: string; size: number } | null>[] = [];
  page.on("response", (r) => {
    const type = r.request().resourceType();
    if (type === "image" || r.url().endsWith("/favicon.ico") || r.url().endsWith(".svg")) return;
    const kind = type === "document" ? "html" : type === "stylesheet" ? "css" : /javascript/.test(r.headers()["content-type"] ?? "") ? "js" : "other";
    got.push(r.body().then((b) => ({ kind, size: brotliCompressSync(b).length }), () => null));
  });
  await page.goto(origin + path);
  await page.waitForLoadState("networkidle");
  await page.mouse.wheel(0, 6000);
  await page.waitForTimeout(300);
  await page.waitForLoadState("networkidle");
  await use(page);
  const all = (await Promise.all(got)).filter((x) => x !== null);
  await page.close();
  if (errors.length) throw new Error(`${origin}${path}: ${errors.join(", ")}`);
  const sum = (kind: string) => kb(all.filter((x) => x.kind === kind).reduce((n, x) => n + x.size, 0));
  return { js: sum("js"), html: sum("html"), css: sum("css"), other: sum("other"), requests: all.length };
}

/** Both have to do the same before a number counts: pick a machine, add a day, read the cost. */
const plan = async (page: Page) => {
  await page.getByRole("button", { name: "Add Platen press" }).click();
  await page.getByRole("button", { name: "One day more" }).click();
  const cost = await page.getByTestId("cost").textContent();
  if (cost !== "€96") throw new Error(`the planner says ${cost}`);
};
const read = async (page: Page) => {
  const words = (await page.locator("main").innerText()).split(/\s+/).length;
  if (words < 120) throw new Error(`the text page has ${words} words`);
};

const weight: Record<string, object> = {};
for (const [name, server] of Object.entries(apps)) {
  const origin = server.url.origin;
  weight[name] = { "/how-lending-works": await measure(origin, "/how-lending-works", read), "/plan": await measure(origin, "/plan", plan) };
  console.log(name, JSON.stringify(weight[name]));
}
await browser.close();
for (const server of Object.values(apps)) server.stop(true);

const version = async (dir: string, name: string) => (await Bun.file(join(dir, "node_modules", name, "package.json")).json()).version;
await Bun.write(
  join(here, "results.json"),
  `${JSON.stringify({ measured: new Date().toLocaleDateString("sv-SE"), versions: { astro: await version(template, "astro"), next: await version(here, "next"), react: await version(here, "react") }, weight }, null, 2)}\n`,
);
