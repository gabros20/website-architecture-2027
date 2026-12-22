// bun run bench: compares five typed links between a browser and a server. Takes about a minute.
// Every link must first prove the same behaviour. Then: weight, type checking time, and calls a second.
import type { Client } from "./domain.ts";
import { weight } from "./weight.ts";

const links = ["fetch", "mini", "orpc", "trpc", "effect"] as const;
const names = { fetch: "fetch + Zod", mini: "fetch + Zod Mini", orpc: "oRPC", trpc: "tRPC", effect: "Effect RPC" };
const median = (n: number[]) => n.toSorted((a, b) => a - b)[Math.floor(n.length / 2)] as number;
const must = (ok: unknown, text: string) => { if (!ok) throw new Error(text); };

async function start(link: string) {
  const child = Bun.spawn(["bun", "serve.ts", link], { stdout: "pipe", stderr: "inherit", env: { ...process.env, NODE_ENV: "production" } });
  const { value } = await child.stdout.getReader().read();
  return { origin: `http://127.0.0.1:${new TextDecoder().decode(value).trim()}`, stop: () => child.kill() };
}

async function behaves(link: string, client: Client) {
  must((await client.list()).length === 40, `${link}: list`);
  must((await client.list("press")).every((i) => i.kind === "press"), `${link}: filter`);
  must((await client.book("item-1", "2027-01-05")) === "booked", `${link}: first booking`);
  must((await client.book("item-1", "2027-01-05")) === "taken", `${link}: second booking`);
  must(await client.book("item-1", "not a day").then(() => false, () => true), `${link}: accepted a wrong day`);
  must(await client.list("spaceship").then(() => false, () => true), `${link}: accepted a wrong kind`);
}

async function types(link: string) {
  const times: number[] = [];
  for (let i = 0; i < 5; i++) {
    const at = performance.now();
    const r = Bun.spawnSync(["node_modules/.bin/tsc", "--ignoreConfig", "--noEmit", "--strict", "--skipLibCheck", "--allowImportingTsExtensions", "--module", "preserve", "--target", "esnext", "--lib", "esnext,dom,dom.iterable", `links/${link}.client.ts`, `links/${link}.server.ts`]);
    must(r.exitCode === 0, `${link}: types\n${r.stdout}`);
    times.push(performance.now() - at);
  }
  return median(times);
}

async function load(call: () => Promise<unknown>, ms: number) {
  let done = 0;
  const until = performance.now() + ms;
  const at = performance.now();
  await Promise.all(Array.from({ length: 32 }, async () => { while (performance.now() < until) { await call(); done++; } }));
  return (done / (performance.now() - at)) * 1000;
}

const lines = async (link: string) => {
  let n = 0;
  for await (const f of new Bun.Glob(`links/${link}.*.ts`).scan(import.meta.dir)) n += (await Bun.file(`${import.meta.dir}/${f}`).text()).split("\n").filter((l) => l.trim()).length;
  return n;
};

const running = new Map<string, { origin: string; stop(): void; client: Client }>();
for (const link of links) {
  const server = await start(link);
  const client: Client = (await import(`./links/${link}.client.ts`)).connect(server.origin);
  await behaves(link, client);
  running.set(link, { ...server, client });
}
console.log("✔ all five behave the same");

// Rounds alternate the order, so a busy moment does not land on one link only.
const reads: Record<string, number[]> = {}, writes: Record<string, number[]> = {};
let day = 0;
for (const { client } of running.values()) await load(() => client.list("press"), 500);
for (let round = 0; round < 5; round++)
  for (const link of round % 2 ? links.toReversed() : links) {
    const { client } = running.get(link) as { client: Client };
    (reads[link] ??= []).push(await load(() => client.list("press"), 900));
    (writes[link] ??= []).push(await load(() => client.book(`${link}-${day++}`, "2027-02-01"), 900));
  }
for (const s of running.values()) s.stop();

const rows = [];
for (const link of links)
  rows.push({
    link: names[link], lines: await lines(link), "KB": +(await weight(link, false)).toFixed(1), "KB with a form": +(await weight(link, true)).toFixed(1),
    "types ms": Math.round(await types(link)), "reads/s": Math.round(median(reads[link] as number[])), "writes/s": Math.round(median(writes[link] as number[])),
    "reads range": `${Math.round(Math.min(...(reads[link] as number[])))}–${Math.round(Math.max(...(reads[link] as number[])))}`,
  });
console.table(rows);
const lock = await Bun.file(`${import.meta.dir}/package.json`).json();
await Bun.write(`${import.meta.dir}/results.json`, `${JSON.stringify({ date: new Date().toISOString(), bun: Bun.version, cpu: `${(await import("node:os")).cpus()[0]?.model}`, versions: lock.dependencies, rows }, null, 2)}\n`);
