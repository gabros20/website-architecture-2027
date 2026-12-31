// The built server as a program of its own, with its clients: what no test inside one process can show.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect, stepId, type Event } from "../src/client.ts";
import { fakeLine } from "../src/features/calls/line.fake.ts";

const PORT = 5409;
const url = `http://localhost:${PORT}`;
const key = "a-key-only-for-this-test-with-many-letters";
const dir = mkdtempSync(join(tmpdir(), "service-"));
let server: Bun.Subprocess | undefined;
afterAll(async () => {
  server?.kill(9);
  await server?.exited;
  rmSync(dir, { recursive: true, force: true });
});

const env = { PATH: process.env.PATH!, AGENT_URL: url, AGENT_KEY: key };
const start = (more: Record<string, string> = {}) =>
  (server = Bun.spawn([process.execPath, "--no-env-file", ".output/main.js"], {
    env: {
      ...env,
      NODE_ENV: "production",
      SCRIPT: "on",
      PORT: String(PORT),
      API_KEY: key,
      DATABASE_URL: `pglite:${dir}/db`,
      ...more,
    },
    stdout: "ignore",
    stderr: "inherit",
  }));
const agent = async (args: string[], stdin = "") => {
  const run = Bun.spawn([process.execPath, "src/cli.ts", ...args], {
    env,
    stdin: new Blob([stdin]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
    run.exited,
  ]);
  return { out: out.trim(), err, code };
};
const client = connect(url, key);
const words = (events: Event[]) =>
  events
    .flatMap((event) => event.parts)
    // Another server went on: what it sends first replaces everything before.
    .reduce((all, part) => {
      if (part.type === "all") return part.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
      return part.type === "text" ? all + part.text : all;
    }, "");

test("the server dies in the middle of an answer, twice, and the client gets the whole answer", async () => {
  start();
  const id = await stepId("test", "count");
  const heard: Event[] = [];
  let deaths = 0;
  const result = await client.run("researcher", "Slowly count from one to twenty and back again", {
    id,
    onEvent(event) {
      heard.push(event);
      if (deaths < 2 && heard.length % 3 === 0) {
        deaths++;
        server!.kill(9);
        void server!.exited.then(() => start());
      }
    },
  });
  expect(deaths).toBe(2);
  expect(result).toContain("back again");
  expect(words(heard)).toBe(result);
  for (let i = 1; i < heard.length; i++) expect(heard[i]!.n).toBeGreaterThanOrEqual(heard[i - 1]!.n);
  // The program that asked starts again too: the same step gives the same task.
  expect(await client.run("researcher", "Slowly count from one to twenty and back again", { id })).toBe(result);
  expect(await client.tasks()).toHaveLength(1);
});

test("a server that is told to stop hands its task over at once", async () => {
  const { id } = await client.start("researcher", "Slowly say something");
  await Bun.sleep(300);
  const old = server!;
  old.kill("SIGTERM");
  expect(await old.exited).toBe(0);
  start();
  const at = Date.now();
  for await (const _ of client.events(id));
  expect((await client.task(id)).state).toBe("done");
  expect(Date.now() - at).toBeLessThan(10_000);
});

test("the terminal: the result on stdout, the rest on stderr, and a question ends with 3", async () => {
  const asked = await agent(["ask", "researcher"], "Hello from a pipe\n");
  expect(asked).toMatchObject({ code: 0, out: expect.stringContaining("You wrote: Hello from a pipe") as string });
  const both = await agent(["ask", "researcher", "What broke?", "-"], "disk full\n");
  expect(both.out).toContain("What broke?\n\ndisk full");
  const note = await agent(["ask", "clerk", "Note:", "buy ink"]);
  expect(note).toMatchObject({ code: 3, out: "" });
  expect(note.err).toContain("note: buy ink");
  const [, id, call] = /agent yes ([\w-]+) (\S+)/.exec(note.err)! as unknown as [string, string, string];
  expect((await agent(["list", "waiting"])).out).toContain(id);
  // Without its question it only shows what is open: another one may have come since somebody looked.
  expect(await agent(["yes", id])).toMatchObject({ code: 3, err: expect.stringContaining("note: buy ink") as string });
  // Nor does the bare number of the call: two helpers can have the same one.
  expect(await agent(["yes", id, call.split("/")[1]!])).toMatchObject({ code: 3 });
  expect(await agent(["no", id, call])).toMatchObject({ code: 0, out: expect.stringContaining("said no") as string });
  // A helper asks, and whoever listens to the task above hears it.
  const lead = await agent(["ask", "lead", "Ask clerk: note: buy paper"]);
  expect(lead).toMatchObject({ code: 3, err: expect.stringContaining("note: buy paper") as string });
  const above = /agent yes ([\w-]+) (\S+)/.exec(lead.err)!.slice(1);
  expect(above[1]).not.toContain(above[0]);
  expect(await agent(["no", ...above])).toMatchObject({ code: 0, out: expect.stringContaining("said no") as string });
  expect((await agent(["agents"])).out).toContain("researcher");
  expect((await agent(["dance", "now"])).code).toBe(2);
  expect((await agent(["ask", "nobody", "Hi"])).code).toBe(1);
}, 20_000);

async function change(more: Record<string, string>) {
  server!.kill(9);
  await server!.exited;
  start(more);
}

test("a copy can leave the work to others and only answer", async () => {
  await change({ AT_ONCE: "0" });
  const { id } = await client.start("researcher", "Hello");
  await Bun.sleep(1_500);
  expect(await client.task(id)).toMatchObject({ state: "working", dollars: { spent: 0 } });
  await change({});
  for await (const _ of client.events(id));
  expect((await client.task(id)).state).toBe("done");
});

/** Without NODE_ENV: the build itself is for production, so a forgotten setting never opens it with the key of development. */
const tries = async (more: Record<string, string>) => {
  const run = Bun.spawn([process.execPath, "--no-env-file", ".output/main.js"], {
    env: { PATH: env.PATH, PORT: "5410", ...more },
    stdout: "ignore",
    stderr: "pipe",
  });
  return { err: await new Response(run.stderr).text(), code: await run.exited };
};
test("a swarm is killed, its server too, and started again it has done everything once", async () => {
  const tasks = Array.from({ length: 12 }, (_, i) => `Slowly number ${i}`);
  const swarm = () =>
    Bun.spawn([process.execPath, "teams/swarm.ts", "researcher", "--at-once", "6"], {
      env,
      stdin: new Blob([tasks.join("\n")]),
      stdout: "pipe",
      stderr: "ignore",
    });
  const before = (await client.tasks()).length;
  const first = swarm();
  await Bun.sleep(900);
  first.kill(9);
  server!.kill(9);
  await server!.exited;
  start();
  const second = swarm();
  const lines = (await new Response(second.stdout).text()).trim().split("\n");
  expect(await second.exited).toBe(0);
  const results = lines.map((line) => JSON.parse(line) as { task: string; ok: boolean });
  expect(results.map((r) => r.task).toSorted()).toEqual(tasks.toSorted());
  expect(results.every((r) => r.ok)).toBe(true);
  expect((await client.tasks()).length - before).toBe(12);
}, 30_000);

test("in production it doesn't start without its settings, or with a new tool that no build has seen", async () => {
  const good = { DATABASE_URL: "pglite:memory", API_KEY: key, SCRIPT: "on" };
  // A misspelled name must not let the script answer real people.
  const model = await tries({ ...good, SCRIPT: "", ANTROPIC_KEY: "x" });
  expect(model).toMatchObject({ code: 1, err: expect.stringContaining("No model") as string });
  const settings = await tries({ DATABASE_URL: "pglite:memory" });
  expect(settings).toMatchObject({ code: 1, err: expect.stringContaining("settings: API_KEY") as string });
  const front = "---\nabout: A\ntools: [act]\n---\nDo it.\n";
  await Bun.write(join(dir, "agents/new/agent.md"), front);
  await Bun.write(join(dir, "agents/new/tools/act.ts"), "export default {};");
  const tool = await tries({ ...good, AGENTS: join(dir, "agents") });
  expect(tool).toMatchObject({ code: 1, err: expect.stringContaining("needs a new build") as string });
}, 20_000);

test("a flow goes on through deaths of its server: agents, a person, a file, and everything once", async () => {
  const text = JSON.stringify({ subject: "paper", questions: ["Slowly, who made it first?", "Where was it sold?"] });
  const { id } = await client.start("briefing", text);
  const watching = agent(["watch", id]);
  const until = async (state: string) => {
    for (;;) {
      const task = await client.task(id);
      if (task.state === state) return task;
      if (["interrupted", "limit"].includes(task.state)) throw new Error(`${task.state} ${task.why ?? ""}`);
      await Bun.sleep(50);
    }
  };
  await until("away");
  await change({});
  const { questions } = await until("waiting");
  expect(questions).toMatchObject([{ task: id, tool: "keep", fields: [["page", expect.any(String)]] }]);
  await change({});
  expect((await agent(["yes", id])).err).toContain("https://example.com/");
  // It slept and woke up several times, and told everything again each time. A terminal shows it once.
  expect((await watching).err.split("· question 1 ")).toHaveLength(2);
  await client.answer(id, questions[0]!.call, true);
  const { result } = await until("done");
  const file = /Kept in (\S+)$/.exec(result!)![1]!;
  expect(await Bun.file(file).text()).toStartWith("# paper\n\n");
  rmSync(file);
  expect(await client.tasks({ parent: id })).toHaveLength(3);
}, 30_000);

async function soon(what: () => unknown) {
  for (const end = Date.now() + 15_000; !what(); await Bun.sleep(20))
    if (Date.now() > end) throw new Error(`Never: ${what.toString()}`);
}

test("a call goes on when its server dies in the middle, and its task does too", async () => {
  const phone = fakeLine("the-key");
  const settings = { CALL_MODEL: "voice", CALL_URL: phone.url, CALL_KEY: "the-key" };
  await change(settings);
  const id = crypto.randomUUID();
  expect(await client.call(id, "an offer", "researcher")).toMatchObject({ sdp: "answer to an offer" });
  const call = phone.opened[0]!.id;
  await soon(() => phone.isHeard(call));
  phone.asks(call, "ask_agent", { request: "Slowly count from one to twenty and back again" }, "Count for me");
  await soon(() => phone.texts().length === 1);
  await change(settings);
  await soon(() => phone.listened === 2);
  await soon(() => phone.texts().length === 2);
  // It has said that the line was away. When it is silent again, it hears the result.
  phone.ends(call);
  await soon(() => phone.texts().some((text) => text.includes("The result:")));
  expect((await client.task(id)).result).toContain("back again");
  // A server that is asked to stop leaves the call to the next one too.
  server!.kill("SIGTERM");
  await server!.exited;
  expect(phone.hungUp).toEqual([]);
  start(settings);
  await soon(() => phone.listened === 3);
  await client.hangUp(id);
  expect(phone.hungUp).toContain(call);
  await phone.stop();
}, 60_000);
