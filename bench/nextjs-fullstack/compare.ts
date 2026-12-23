// bun compare.ts            page weight of both apps, in a browser
// bun compare.ts --speed    also answers per second, waiting time and memory, on a real Postgres in Docker
// Both apps have to be built. Runs alternate, so a busy moment hits both. Writes results.json.
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { availableParallelism, cpus, loadavg } from "node:os";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

const here = import.meta.dirname;
const speed = process.argv.includes("--speed");
const start = join(here, "../../templates/5-tanstack-start-fullstack");
const apps = [
  { name: "TanStack Start", dir: start, port: 4426, serve: [process.execPath, ".output/server/index.mjs"] },
  { name: "Next.js", dir: here, port: 4406, serve: [process.execPath, "--bun", "node_modules/next/dist/bin/next", "start", "--port", "4406"] },
  // Most people run Next.js on Node, so its speed counts there too. The pages are the same, so they are weighed once.
  ...(speed ? [{ name: "Next.js on Node", dir: here, port: 4407, serve: ["node", "node_modules/next/dist/bin/next", "start", "--port", "4407"] }] : []),
];
const pages = ["/tools", "/tools/platen-press", "/sign-in"];
const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const kb = (n: number) => Math.round(n / 102.4) / 10;
const br = (body: Uint8Array) => brotliCompressSync(body).length;
const sh = (cmd: string[], env = {}) => {
  const r = Bun.spawnSync(cmd, { cwd: here, env: { ...process.env, ...env } });
  if (r.exitCode) throw new Error(`${cmd.join(" ")}\n${r.stderr}`);
  return r.stdout.toString().trim();
};

const box = `compare-${process.pid}`;
const servers: Bun.Subprocess[] = [];
const cleanUp = () => {
  for (const s of servers) s.kill();
  if (speed) Bun.spawnSync(["docker", "rm", "-f", box]);
};
process.on("exit", cleanUp);
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(1));

let database = (_: number) => "pglite:memory";
if (speed) {
  // A throwaway database that only this machine can reach. --pull=never: it never downloads anything.
  const password = crypto.randomUUID();
  sh(["docker", "run", "-d", "--rm", "--pull=never", "--name", box, "-p", "127.0.0.1:55439:5432", "-e", "POSTGRES_PASSWORD", "postgres:17-alpine"], { POSTGRES_PASSWORD: password });
  while (Bun.spawnSync(["docker", "exec", box, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]).exitCode) await Bun.sleep(200);
  for (const i of apps.keys()) Bun.spawnSync(["docker", "exec", box, "createdb", "-U", "postgres", `app${i}`]);
  database = (i) => `postgres://postgres:${password}@127.0.0.1:55439/app${i}`;
  for (const [i, app] of apps.entries()) {
    for (const step of ["db:migrate", "db:seed"]) {
      const r = Bun.spawnSync([process.execPath, "run", step], { cwd: app.dir, env: { ...process.env, DATABASE_URL: database(i) } });
      if (r.exitCode) throw new Error(`${step} ${app.name}\n${r.stderr}`);
    }
  }
}

for (const [i, app] of apps.entries()) {
  servers.push(
    Bun.spawn([...app.serve], {
      cwd: app.dir,
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(app.port),
        SITE_URL: `http://localhost:${app.port}`,
        DATABASE_URL: database(i),
        BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
      },
    }),
  );
  for (let n = 0; ; n++) {
    if ((await fetch(`http://localhost:${app.port}/api/health`).catch(() => null))?.ok) break;
    if (n > 100) throw new Error(`${app.name} did not start`);
    await Bun.sleep(200);
  }
}

// Weight. Every file is compressed by us in the same way, so the servers' own settings do not matter.
const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : "chrome" });
const weight: Record<string, Record<string, object>> = {};
for (const app of apps.slice(0, 2)) {
  weight[app.name] = {};
  for (const path of pages) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const got: Promise<{ type: string; js: boolean; size: number } | null>[] = [];
    page.on("response", (r) =>
      got.push(
        r.body().then(
          (b) => ({ type: r.request().resourceType(), js: /javascript/.test(r.headers()["content-type"] ?? ""), size: br(b) }),
          () => null,
        ),
      ),
    );
    await page.goto(`http://localhost:${app.port}${path}`);
    await page.waitForLoadState("networkidle");
    const all = (await Promise.all(got)).filter((x) => x !== null);
    const sum = (xs: typeof all) => kb(xs.reduce((n, x) => n + x.size, 0));
    weight[app.name]![path] = {
      js: sum(all.filter((x) => x.js)),
      html: sum(all.filter((x) => x.type === "document")),
      css: sum(all.filter((x) => x.type === "stylesheet")),
      data: sum(all.filter((x) => x.type === "fetch")),
      requests: all.length,
    };
    await page.close();
  }
}
let race: string[] | undefined;
if (speed) {
  // The live race of the home page, on this Postgres instead of the one in memory.
  const page = await browser.newPage();
  await page.goto(`http://localhost:${apps[0]!.port}/`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Let them all click" }).click();
  await page.locator(".outcome strong").nth(1).waitFor();
  race = await page.locator(".outcome").allTextContents();
  console.log("race:", race);
}
await browser.close();
for (const path of pages) console.log(path, apps.slice(0, 2).map((a) => `${a.name} ${JSON.stringify(weight[a.name]![path])}`).join("\n        "));

let measured: object | undefined;
if (speed) {
  const load = loadavg()[0]!;
  if (load > availableParallelism() * 0.7) console.warn(`! load ${load.toFixed(0)}: too busy for numbers you can publish`);
  const plain = { "accept-encoding": "identity" };
  const hit = async (port: number, path: string) => {
    const t = performance.now();
    const r = await fetch(`http://localhost:${port}${path}`, { headers: plain });
    await r.arrayBuffer();
    if (r.status !== 200) throw new Error(`${port}${path} answered ${r.status}`);
    return performance.now() - t;
  };
  /** One second with `lanes` visitors at the same time. */
  const second = async (port: number, path: string, lanes: number) => {
    let n = 0;
    const from = performance.now();
    await Promise.all(Array.from({ length: lanes }, async () => { while (performance.now() - from < 1000) { await hit(port, path); n++; } }));
    return n / ((performance.now() - from) / 1000);
  };
  /** Every app goes first equally often. */
  const order = (i: number) => [...apps.keys()].map((k) => (k + i) % apps.length);
  for (const a of apps) for (const p of pages) await second(a.port, p, 10); // warm up
  const out: Record<string, Record<string, object>> = {};
  for (const path of pages) {
    const waits = apps.map(() => [] as number[]);
    const rates = apps.map(() => [] as number[]);
    for (let i = 0; i < 150; i++) for (const k of order(i)) waits[k]!.push(await hit(apps[k]!.port, path));
    for (let i = 0; i < 5; i++) for (const k of order(i)) rates[k]!.push(await second(apps[k]!.port, path, 20));
    for (const [k, a] of apps.entries())
      (out[a.name] ??= {})[path] = {
        oneVisitorMs: +median(waits[k]!).toFixed(2),
        perSecond: Math.round(median(rates[k]!)),
        perSecondRange: [Math.round(Math.min(...rates[k]!)), Math.round(Math.max(...rates[k]!))],
      };
    console.log(path, apps.map((a) => `${a.name} ${JSON.stringify(out[a.name]![path])}`).join("\n        "));
  }
  /** The server and everything it started. */
  const memory = (pid: number): number => {
    const rows = sh(["ps", "-axo", "pid=,ppid=,rss="]).split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const own = (id: number): number => rows.reduce((n, [p, pp, rss]) => n + (p === id ? rss! : 0) + (pp === id ? own(p!) : 0), 0);
    return Math.round(own(pid) / 1024);
  };
  measured = { load: +load.toFixed(1), loadAfter: +loadavg()[0]!.toFixed(1), pages: out, race, memoryMB: Object.fromEntries(apps.map((a, i) => [a.name, memory(servers[i]!.pid)])) };
  console.log(JSON.stringify(measured));
}

const file = Bun.file(join(here, "results.json"));
const before = (await file.exists()) ? await file.json() : {};
await Bun.write(file, `${JSON.stringify({ ...before, date: new Date().toLocaleDateString("sv-SE"), machine: cpus()[0]!.model, bun: Bun.version, weight, ...(measured && { speed: measured }) }, null, 2)}\n`);
process.exit(0);
