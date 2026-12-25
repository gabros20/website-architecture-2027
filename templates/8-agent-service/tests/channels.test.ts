// The built server with a bot, and a made-up Telegram that it asks for news.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    PORT: "5411",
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
