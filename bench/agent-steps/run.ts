// bun run.ts: what it costs that templates/7-ai-agents saves every step of an answer. The same scripted model uses the
// same tool ten times, once in the engine of the template on a real Postgres and once in a loop of the AI SDK that
// keeps everything in memory. The model and the tool take no time, so what is left is the work around them.
// Needs Docker and the packages of the template. Writes results.json, which the page of the template quotes.
import { arch, cpus } from "node:os";
import { join } from "node:path";
import type { Tool } from "../../templates/7-ai-agents/src/features/chat/tool.server.ts";

const template = join(import.meta.dir, "../../templates/7-ai-agents");
const IMAGE = "pgvector/pgvector:pg17";
const [STEPS, ROUNDS] = [10, 60];
const docker = (...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["docker", ...args]);
  if (exitCode) throw new Error(stderr.toString());
  return stdout.toString().trim();
};

const box = docker("run", "--rm", "-d", "-e", "POSTGRES_PASSWORD=bench", "-p", "127.0.0.1::5432", IMAGE);
try {
  const port = docker("port", box, "5432").split(":").at(-1);
  Object.assign(process.env, { DATABASE_URL: `postgres://postgres:bench@127.0.0.1:${port}/postgres` });
  const from = <T>(path: string) => import(join(template, path)) as Promise<T>;
  const { drizzle } = await from<typeof import("../../templates/7-ai-agents/node_modules/drizzle-orm/postgres-js")>("node_modules/drizzle-orm/postgres-js");
  const { migrate } = await from<typeof import("../../templates/7-ai-agents/node_modules/drizzle-orm/postgres-js/migrator")>("node_modules/drizzle-orm/postgres-js/migrator");
  const { default: postgres } = await from<typeof import("../../templates/7-ai-agents/node_modules/postgres")>("node_modules/postgres");
  const { streamText, isStepCount, tool: sdkTool } = await from<typeof import("../../templates/7-ai-agents/node_modules/ai")>("node_modules/ai");
  const { z } = await from<typeof import("../../templates/7-ai-agents/src/lib/zod.ts")>("src/lib/zod.ts");
  const { scripted } = await from<typeof import("../../templates/7-ai-agents/src/server/scripted.server.ts")>("src/server/scripted.server.ts");
  const { user } = await from<typeof import("../../templates/7-ai-agents/src/features/account/tables.server.ts")>("src/features/account/tables.server.ts");
  const { ask } = await from<typeof import("../../templates/7-ai-agents/src/features/chat/store.server.ts")>("src/features/chat/store.server.ts");
  const { tool } = await from<typeof import("../../templates/7-ai-agents/src/features/chat/tool.server.ts")>("src/features/chat/tool.server.ts");
  const { work } = await from<typeof import("../../templates/7-ai-agents/src/features/runs/work.server.ts")>("src/features/runs/work.server.ts");

  let queries = 0;
  const client = postgres(process.env.DATABASE_URL!, { max: 10, prepare: false, onnotice: () => {}, debug: () => void queries++ });
  for (let tries = 0; ; tries++)
    try {
      await client`select 1`;
      break;
    } catch (error) {
      if (tries > 60) throw error;
      await Bun.sleep(500);
    }
  // The image starts Postgres twice, the first time only to set it up.
  await Bun.sleep(2_000);
  const db = drizzle({ client });
  await migrate(db, { migrationsFolder: join(template, "drizzle") });
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });

  const input = z.object({ sheets: z.number() });
  const run = () => Promise.resolve("36 euros");
  const model = () => {
    let calls = 0;
    return scripted(() => (calls++ < STEPS ? { use: [{ name: "price", input: { sheets: calls } }] } : { say: "36 euros." }));
  };
  const price = { input: 0, cached: 0, written: 0, output: 0 };
  async function ours() {
    const question = { threadId: crypto.randomUUID(), id: crypto.randomUUID(), text: "What does paper cost?", model: "scripted", instructions: "Be brief." };
    const got = await ask(db as never, "ada", question);
    if (typeof got === "string") throw new Error(got);
    const tools: Record<string, Tool> = { price: tool({ about: "Looks up the price of paper", risk: "read", input, run }) };
    const setup = { model: { id: "scripted", name: "Script", model: model(), price, output: 100, window: 1_000_000 }, tools, limits: [{ key: "ada", most: 1, hours: 1 }] };
    const start = performance.now();
    if ((await work(db as never, got.run.id, () => setup)) !== "done") throw new Error("not done");
    return performance.now() - start;
  }
  async function loop() {
    const start = performance.now();
    const answer = streamText({
      model: model(),
      tools: { price: sdkTool({ description: "Looks up the price of paper", inputSchema: input, execute: run }) },
      prompt: "What does paper cost?",
      stopWhen: isStepCount(STEPS + 5),
    });
    await answer.consumeStream();
    if ((await answer.steps).length !== STEPS + 1) throw new Error("not done");
    return performance.now() - start;
  }

  const times: Record<"ours" | "loop", number[]> = { ours: [], loop: [] };
  for (let i = 0; i < ROUNDS + 10; i++)
    for (const [name, once] of [["ours", ours], ["loop", loop]] as const) {
      const time = await once();
      if (i >= 10) times[name].push(time / STEPS); // the first ten warm up
    }
  queries = 0;
  await ours();
  const perStep = Math.round(queries / STEPS);
  const at = (all: number[], part: number) => +all.toSorted((a, b) => a - b)[Math.floor(all.length * part)]!.toFixed(1);
  const [version] = await client`show server_version`;
  const result = {
    date: new Date().toISOString().slice(0, 10),
    machine: `${cpus()[0]!.model}, ${arch()}, ${process.platform}`,
    bun: Bun.version,
    postgres: (version!.server_version as string).split(" ")[0],
    ai: ((await Bun.file(join(template, "node_modules/ai/package.json")).json()) as { version: string }).version,
    steps: STEPS,
    rounds: ROUNDS,
    queriesPerStep: perStep,
    msPerStep: Object.fromEntries(Object.entries(times).map(([name, all]) => [name, { median: at(all, 0.5), p95: at(all, 0.95) }])),
  };
  await client.end();
  console.log(result);
  await Bun.write(join(import.meta.dir, "results.json"), `${JSON.stringify(result, null, 2)}\n`);
} finally {
  docker("stop", "-t", "1", box);
}
