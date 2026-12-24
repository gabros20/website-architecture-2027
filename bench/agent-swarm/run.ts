// bun run.ts: twelve tasks for two servers of templates/8-agent-service on one Postgres. Three times at once: nothing
// happens, one server loses its power, or it is asked to stop because a new version is there. The model is a small
// server in here. Each agent server has its own address for it, so it sees who works on which step, and when.
// Then it starts this service and the whole web app of templates/7-ai-agents five times each: how long until the first
// answer, and how much memory while there is nothing to do.
// Needs Docker, and the packages and the build of both templates. Writes results.json, which site/src/agent-service.html shows.
import { arch, cpus } from "node:os";
import { join } from "node:path";
import { connect } from "../../templates/8-agent-service/src/client.ts";

const template = join(import.meta.dir, "../../templates/8-agent-service");
const [TASKS, LOOKS, AT, AT_ONCE] = [12, 3, 3_000, 6];
const key = "a-key-only-for-this-recording-and-nothing-else";
const docker = (...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["docker", ...args]);
  if (exitCode) throw new Error(stderr.toString());
  return stdout.toString().trim();
};

type Step = { task: number; step: number; server: number; from: number; to: number; ok: boolean };
type Run = { start: number; steps: Step[] };
const runs: Record<string, Run> = Object.fromEntries(["calm", "plug", "update"].map((name) => [name, { start: 0, steps: [] }]));

/** Speaks the format of OpenAI. It looks something up three times, then answers, and takes one to three seconds for each. */
const model = Bun.serve({
  port: 0,
  idleTimeout: 60,
  async fetch(request) {
    const [, name, server] = new URL(request.url).pathname.split("/");
    const { messages } = (await request.json()) as { messages: { role: string; content: unknown }[] };
    const task = Number(/Page (\d+)/.exec(JSON.stringify(messages.find((m) => m.role === "user")))![1]);
    const step = messages.filter((m) => m.role === "tool").length + 1;
    const run = runs[name!]!;
    const now = () => Math.round(performance.now() - run.start);
    const one: Step = { task, step, server: Number(server), from: now(), to: 0, ok: false };
    run.steps.push(one);
    const takes = 1_000 + ((task * 7 + step * 5) % 11) * 180;
    const chunk = (delta: object, finish: string | null = null) =>
      `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: "recorded", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
    return new Response(
      new ReadableStream({
        async start(stream) {
          const say = (text: string) => stream.enqueue(new TextEncoder().encode(text));
          const gone = new Promise<true>((done) => request.signal.addEventListener("abort", () => done(true)));
          try {
            say(chunk({ role: "assistant", content: "" }));
            const left = await Promise.race([gone, Bun.sleep(takes).then(() => false)]);
            one.to = now();
            if (left) return stream.close();
            if (step <= LOOKS) {
              const call = { index: 0, id: `look-${step}`, type: "function", function: { name: "look_back", arguments: JSON.stringify({ words: `part ${step}` }) } };
              say(chunk({ tool_calls: [call] }) + chunk({}, "tool_calls"));
            } else say(chunk({ content: `Page ${task} is done.` }) + chunk({}, "stop"));
            say("data: [DONE]\n\n");
            stream.close();
            one.ok = true;
          } catch {
            one.to ||= now();
          }
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    );
  },
});

const box = docker("run", "--rm", "-d", "-e", "POSTGRES_PASSWORD=bench", "-p", "127.0.0.1::5432", "pgvector/pgvector:pg17");
const servers: Bun.Subprocess[] = [];
try {
  const port = docker("port", box, "5432").split(":").at(-1);
  // Asked over the network: during its very first start Postgres answers only inside the container.
  for (let i = 0; i < 60 && Bun.spawnSync(["docker", "exec", box, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]).exitCode; i++) await Bun.sleep(250);

  const record = async (name: string, first: number) => {
    docker("exec", box, "createdb", "-h", "127.0.0.1", "-U", "postgres", name);
    const env = { PATH: process.env.PATH!, NODE_ENV: "production", API_KEY: key, AT_ONCE: String(AT_ONCE), DATABASE_URL: `postgres://postgres:bench@127.0.0.1:${port}/${name}`, MODEL_NAME: "recorded" };
    const moved = Bun.spawnSync([process.execPath, "scripts/migrate.ts"], { cwd: template, env });
    if (moved.exitCode) throw new Error(moved.stderr.toString());
    const start = async (n: number) => {
      const url = `http://127.0.0.1:${first + n}`;
      const server = Bun.spawn([process.execPath, ".output/main.js"], { cwd: template, env: { ...env, PORT: String(first + n), MODEL_URL: `${model.url.origin}/${name}/${n}` }, stdout: "ignore", stderr: "inherit" });
      servers.push(server);
      for (let i = 0; i < 80 && !(await fetch(`${url}/health`).catch(() => undefined))?.ok; i++) await Bun.sleep(50);
      return { server, client: connect(url, key) };
    };
    const one = await start(1);
    const { client } = await start(2);
    const run = runs[name]!;
    run.start = performance.now();
    const all = Array.from({ length: TASKS }, (_, i) => client.run("researcher", `Page ${i + 1}: which pages mention a refund?`));
    await Bun.sleep(AT);
    const stopped = Math.round(performance.now() - run.start);
    if (name === "plug") one.server.kill(9);
    if (name === "update") {
      one.server.kill("SIGTERM");
      await start(3);
    }
    const answers = await Promise.all(all);
    const seconds = Math.round((performance.now() - run.start) / 100) / 10;
    const wrong = answers.filter((text, i) => text !== `Page ${i + 1} is done.`);
    if (wrong.length || (await client.tasks()).length !== TASKS) throw new Error(`${name}: ${wrong.length} wrong answers`);
    const steps = run.steps.toSorted((a, b) => a.task - b.task || a.from - b.from);
    for (let task = 1; task <= TASKS; task++)
      for (let step = 1; step <= LOOKS + 1; step++) {
        const good = steps.filter((s) => s.task === task && s.step === step && s.ok).length;
        if (good !== 1) throw new Error(`${name}: step ${step} of task ${task} was finished ${good} times`);
      }
    return [name, { ...(name === "calm" ? {} : { stopped }), seconds, broken: steps.filter((s) => !s.ok).length, steps: steps.map((s) => [s.task, s.step, s.server, s.from, s.to, s.ok ? 1 : 0]) }] as const;
  };
  const recorded = await Promise.all([record("calm", 5450), record("plug", 5460), record("update", 5470)]);

  // One after the other, on a quiet machine: what runs beside it would be measured too.
  const measure = async (folder: string, main: string, more: Record<string, string>) => {
    const name = `size_${more.PORT}`;
    docker("exec", box, "createdb", "-h", "127.0.0.1", "-U", "postgres", name);
    const cwd = join(import.meta.dir, "../../templates", folder);
    const env = { PATH: process.env.PATH!, NODE_ENV: "production", DATABASE_URL: `postgres://postgres:bench@127.0.0.1:${port}/${name}`, ...more };
    const moved = Bun.spawnSync(["bun", "run", "db:migrate"], { cwd, env });
    if (moved.exitCode) throw new Error(moved.stderr.toString());
    const all: { ms: number; mb: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const at = performance.now();
      const server = Bun.spawn([process.execPath, main], { cwd, env, stdout: "ignore", stderr: "inherit" });
      servers.push(server);
      while (!(await fetch(`http://127.0.0.1:${more.PORT}/health`).catch(() => undefined))) await Bun.sleep(1);
      const ms = performance.now() - at;
      await Bun.sleep(1_500);
      const mb = Number(Bun.spawnSync(["ps", "-o", "rss=", "-p", String(server.pid)]).stdout.toString()) / 1024;
      if (i) all.push({ ms, mb }); // the first one warms the disk up
      server.kill(9);
      await server.exited;
    }
    const middle = (key: "ms" | "mb") => Math.round(all.map((one) => one[key]).toSorted((a, b) => a - b)[2]!);
    return { startMs: middle("ms"), idleMb: middle("mb") };
  };
  const size = {
    service: await measure("8-agent-service", ".output/main.js", { PORT: "5480", API_KEY: key }),
    app: await measure("7-ai-agents", ".output/server/index.mjs", { PORT: "5481", SITE_URL: "http://127.0.0.1:5481", BETTER_AUTH_SECRET: key }),
  };
  console.log(size);
  const result = {
    date: new Date().toISOString().slice(0, 10),
    machine: `${cpus()[0]!.model}, ${arch()}, ${process.platform}`,
    bun: Bun.version,
    postgres: docker("exec", box, "postgres", "--version").split(" ")[2],
    tasks: TASKS,
    steps: LOOKS + 1,
    atOnce: AT_ONCE,
    columns: ["task", "step", "server", "from", "to", "finished"],
    size,
    runs: Object.fromEntries(recorded),
  };
  for (const [name, run] of recorded) console.log(name, { ...run, steps: run.steps.length });
  // One step in a line, so a new recording can be compared.
  await Bun.write(join(import.meta.dir, "results.json"), `${JSON.stringify(result, null, 2).replace(/\[\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+)\s+\]/g, "[$1, $2, $3, $4, $5, $6]")}\n`);
} finally {
  for (const server of servers) server.kill(9);
  model.stop(true);
  docker("stop", "-t", "1", box);
}
