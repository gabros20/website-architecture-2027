// The factory with the built server, a runner for sandboxes and a real project in git. Only the model is a script.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boxes, BOX_KEY } from "../scripts/boxes.ts";
import { connect } from "../src/client.ts";
import { gitIn } from "../teams/factory.ts";

const url = "http://localhost:5411";
const key = "a-key-only-for-this-test-with-many-letters";
const dir = mkdtempSync(join(tmpdir(), "factory-"));
const runner = boxes();
const env = { PATH: process.env.PATH!, HOME: dir, SANDBOX: runner.url, SANDBOX_KEY: BOX_KEY };
const server = Bun.spawn([process.execPath, "--no-env-file", ".output/main.js"], {
  env: { ...env, NODE_ENV: "production", SCRIPT: "on", PORT: "5411", API_KEY: key, DATABASE_URL: `pglite:${dir}/db` },
  stdout: "ignore",
  stderr: "inherit",
});
const folder = join(dir, "ink");
const git = gitIn(folder);
const say = async (...args: string[]) => new TextDecoder().decode(await git(args)).trim();

beforeAll(async () => {
  await Bun.write(join(folder, "check.sh"), "test -s NEWS.md\n");
  await Bun.write(join(folder, "NEWS.md"), "Nothing yet\n");
  await git(["init", "-q", "-b", "main"]);
  await git(["config", "user.name", "Ada"]);
  await git(["config", "user.email", "ada@example.com"]);
  await git(["add", "-A"]);
  await git(["commit", "-qm", "First"]);
});
afterAll(async () => {
  server.kill(9);
  await server.exited;
  await runner.stop();
  rmSync(dir, { recursive: true, force: true });
});

test("a sentence becomes a branch, and a command that takes long lets the answer sleep", async () => {
  // Longer than an answer waits with its server, so the clock has to bring the result.
  const task = "Run: sleep 17; echo 'Ink has a price list' > NEWS.md";
  const factory = async () => {
    const run = Bun.spawn([process.execPath, "teams/factory.ts", folder, task, "--check", "sh check.sh"], {
      env: { ...env, AGENT_URL: url, AGENT_KEY: key },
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
  const first = await factory();
  expect(first).toMatchObject({ code: 0, out: expect.stringMatching(/^factory\/[0-9a-f]{12}$/) as string });
  expect(await say("show", `${first.out}:NEWS.md`)).toBe("Ink has a price list");
  expect(await say("log", "-1", "--format=%b", first.out)).toContain("A second agent has read it.");
  expect(await say("status", "--porcelain")).toBe("");
  const client = connect(url, key);
  const tasks = await client.tasks();
  expect(tasks.map((one) => one.agent).toSorted()).toEqual(["builder", "reviewer"]);
  // Started again, it finds its steps and does none of them twice.
  expect((await factory()).out).toBe(first.out);
  expect(await client.tasks()).toHaveLength(2);
  const builder = tasks.find((one) => one.agent === "builder")!;
  expect(runner.folders.has(`chat-${builder.id}`)).toBe(true);
  await client.remove(builder.id);
  expect(runner.folders.has(`chat-${builder.id}`)).toBe(false);
}, 60_000);
