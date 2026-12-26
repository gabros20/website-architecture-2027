// The built server with a bot, and a made-up Telegram that it asks for news. Then the same with Slack, which calls it, and GitHub.
import { createHmac } from "node:crypto";
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP, fakeGithub, SHOP } from "../src/features/channels/github.fake.ts";
import { fakeTelegram, message } from "../src/features/channels/telegram.fake.ts";

const dir = mkdtempSync(join(tmpdir(), "channels-"));
let server: Bun.Subprocess | undefined;
const start = (env: Record<string, string>) =>
  (server = Bun.spawn([process.execPath, "--no-env-file", ".output/main.js"], {
    env,
    stdout: "ignore",
    stderr: "inherit",
  }));
afterAll(async () => {
  server?.kill(9);
  await server?.exited;
  rmSync(dir, { recursive: true, force: true });
});

test("people in a chat get their answers, whenever the server dies", async () => {
  const token = "123:a-token-only-for-this-test-here";
  const bots = fakeTelegram(token);
  const people = [1, 2, 3, 4, 5, 6];
  const env = {
    PATH: process.env.PATH!,
    NODE_ENV: "production",
    SCRIPT: "on",
    PORT: "5413",
    API_KEY: "a-key-only-for-this-test-with-many-letters",
    DATABASE_URL: `pglite:${dir}/db`,

    TELEGRAM_BOT_TOKEN: token,
    TELEGRAM_API: bots.url,
    TELEGRAM_ALLOW: people.join(),
    TELEGRAM_AGENT: "editor",
  };
  bots.news = people.map((person) => message(`Slowly say hello to ${person} and ${"on and ".repeat(8)}on`, person));
  let deaths = 0;
  start(env);
  for (const pause of [1_300, 1_900, 2_400]) {
    await Bun.sleep(pause);
    server!.kill(9);
    await server!.exited;
    start(env);
    deaths++;
  }
  const got = (person: number) =>
    bots.sent.filter(({ method, body }) => method === "sendMessage" && body.chat_id === person);
  // What a dead server held goes out after a minute at the latest.
  for (const until = Date.now() + 80_000; people.some((person) => !got(person).length) && Date.now() < until;)
    await Bun.sleep(200);
  for (const person of people) expect(String(got(person)[0]?.body.text)).toContain(`hello to ${person}`);
  // Once, or twice for whoever was sent to in the moment of a death.
  expect(people.flatMap(got).length).toBeLessThanOrEqual(people.length + deaths);
  await bots.stop();
}, 120_000);

test("what Slack brought gets its answer, also when the server dies right after saying that it has it", async () => {
  const [port, secret] = ["5414", "a-secret-only-for-this-test"];
  const sent: string[] = [];
  const slack = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (pathname.endsWith("/conversations.open")) return Response.json({ ok: true, channel: { id: "D1" } });
      sent.push(new URLSearchParams(await request.text()).get("blocks") ?? "");
      return Response.json({ ok: true, ts: String(sent.length) });
    },
  });
  const env = {
    PATH: process.env.PATH!,
    NODE_ENV: "production",
    SCRIPT: "on",
    PORT: port,
    API_KEY: "a-key-only-for-this-test-with-many-letters",
    DATABASE_URL: `pglite:${dir}/slack`,
    SLACK_BOT_TOKEN: "xoxb-only-for-this-test",
    SLACK_SIGNING_SECRET: secret,
    SLACK_ALLOW: "U1",
    SLACK_AGENT: "editor",
    SLACK_API: new URL("/api/", slack.url).href,
  };
  /** Slack asks again when it hears nothing. */
  async function bring(ts: string, text: string) {
    const event = { type: "message", channel_type: "im", channel: "D1", user: "U1", ts, text };
    const body = JSON.stringify({ type: "event_callback", team_id: "T1", event });
    for (;;) {
      const time = String(Math.floor(Date.now() / 1000));
      const signature = `v0=${createHmac("sha256", secret).update(`v0:${time}:${body}`).digest("hex")}`;
      const headers = { "x-slack-request-timestamp": time, "x-slack-signature": signature };
      const given = await fetch(`http://localhost:${port}/channels/slack`, { method: "POST", headers, body }).catch(
        () => undefined,
      );
      if (given?.ok) return;
      await Bun.sleep(100);
    }
  }
  server?.kill(9);
  await server?.exited;
  start(env);
  await bring("1.1", "Slowly say hello to Ada");
  server!.kill(9);
  await server!.exited;
  start(env);
  await bring("1.1", "Slowly say hello to Ada");
  for (const until = Date.now() + 80_000; !sent.length && Date.now() < until;) await Bun.sleep(200);
  await Bun.sleep(1_500);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("hello to Ada");
  await slack.stop(true);
}, 120_000);

test("a comment on GitHub gets one answer, also when the server was dead when it was written and dies again", async () => {
  const github = await fakeGithub();
  const env = {
    PATH: process.env.PATH!,
    NODE_ENV: "production",
    SCRIPT: "on",
    PORT: "5415",
    API_KEY: "a-key-only-for-this-test-with-many-letters",
    DATABASE_URL: `pglite:${dir}/github`,
    GITHUB_APP_ID: APP,
    GITHUB_APP_KEY: Buffer.from(github.key).toString("base64"),
    GITHUB_REPOS: SHOP,
    GITHUB_ALLOW: String(github.ids.ada),
    GITHUB_AGENT: "editor",
    GITHUB_API: github.url,
  };
  server?.kill(9);
  await server?.exited;
  const { number } = await github.open("ada", "Hello", "@agents Slowly say hello to Ada");
  start(env);
  for (const until = Date.now() + 20_000; !github.nods.length && Date.now() < until;) await Bun.sleep(50);
  expect(github.nods).toHaveLength(1);
  server!.kill(9);
  await server!.exited;
  // The next answer arrives, and the server never hears so.
  github.answers = ["lost"];
  start(env);
  for (const until = Date.now() + 80_000; !(await github.bot(number)).length && Date.now() < until;)
    await Bun.sleep(200);
  await Bun.sleep(4_000);
  const said = await github.bot(number);
  expect(said).toHaveLength(1);
  expect(said[0]).toContain("hello to Ada");
  await github.stop();
}, 120_000);
