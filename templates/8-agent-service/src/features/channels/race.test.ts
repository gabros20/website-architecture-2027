// Several servers with the same bot, and people who write at the same moment. Like tasks/race.test.ts it needs a real,
// empty Postgres: RACE_URL=postgres://… bun test channels/race.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import type { Agent } from "../agents/read.server.ts";
import { worker } from "../runs/start.server.ts";
import { tasks } from "../tasks/tables.server.ts";
import { channelPosts } from "./tables.server.ts";
import { fakeTelegram, message } from "./telegram.fake.ts";
import { openTelegram, receive } from "./telegram.server.ts";

const url = process.env.RACE_URL;
const race = test.skipIf(!url);
const token = "123:a-token-only-for-this-race";
const bots = fakeTelegram(token);
const plain = { name: "plain", about: "", instructions: "Be brief.", version: "1", dollars: 1, steps: 10, team: [] };
const agent: Agent = { ...plain, tools: [], has: {} };
const agents = new Map([["plain", agent]]);
const people = Array.from({ length: 25 }, (_, i) => 100 + i);
let client: postgres.Sql;
let db: Db;
let stops: (() => Promise<unknown>)[] = [];
let poke = () => {};
beforeAll(async () => {
  if (!url) return;
  client = postgres(url, { max: 50, onnotice: () => {} });
  const real = drizzle({ client, schema });
  await migrate(real, { migrationsFolder: "drizzle" });
  db = real;
  const get = () => Promise.resolve(db);
  const servers = Array.from({ length: 4 }, () => worker(get, agents));
  poke = () => servers.forEach((server) => server.poke());
  const settings = {
    token,
    api: bots.url,
    allow: people,
    agent: "plain",
    dollars: 1_000,
    address: "https://a.example",
  };
  const all = await Promise.all(
    servers.map(() => openTelegram({ ...settings, secret: "s", works: true }, { db: get, agents, poke })),
  );
  stops = [...servers, ...all].map((one) => () => one.stop());
});
afterAll(async () => {
  await Promise.all(stops.map((stop) => stop()));
  await client?.end();
  await bots.stop();
});

race(
  "everybody has one conversation, every message is heard once, and every answer is sent once and in order",
  async () => {
    const allow = new Set(people.map(String));
    const desk = { channel: "telegram", bot: "123", sign: "/" as const, allow, agent, poke };
    const given = people.flatMap((person) => [1, 2, 3].map((i) => message(`Message ${i} of ${person}`, person)));
    // Some stop what runs, and that comes three times too.
    const halts = people.filter((person) => person % 3 === 0).map((person) => message("/stop", person));
    // Each one arrives three times, at whatever moment.
    await Promise.all(
      [...given, ...given, ...given, ...halts, ...halts, ...halts].map(async (one) => {
        await Bun.sleep(Math.random() * 1_500);
        // Told that it is busy, a person writes it again.
        while (JSON.stringify(await receive(db, desk, one)).includes("busy right now")) await Bun.sleep(200);
      }),
    );
    const mine = like(tasks.owner, "telegram/%");
    expect(await db.select().from(tasks).where(mine)).toHaveLength(people.length);
    const open = async () => {
      const posts = await db.select().from(channelPosts).orderBy(channelPosts.n);
      const heard = posts.map(({ text }) => text).join("\n");
      const [busy] = await client`select 1 from runs where status in ('working', 'away') limit 1`;
      return (
        !!busy ||
        posts.some((post) => post.state !== "done") ||
        people.some((person) => person % 3 && !heard.includes(`of ${person}`))
      );
    };
    while (await open()) await Bun.sleep(200);
    // Nobody's last words lie around in an answer that is over.
    const left = client`select 1 from inbox i join runs r on r.id = i.run_id where r.status = 'done'`;
    expect(await left).toHaveLength(0);
    // Whatever still comes would be one too many.
    await Bun.sleep(2_500);
    const posts = await db.select().from(channelPosts).orderBy(channelPosts.n);
    expect(posts.every(({ tries, state }) => tries === 1 && state === "done")).toBe(true);
    const sent = bots.sent.filter(({ method }) => method === "sendMessage");
    for (const person of people)
      expect(sent.filter(({ body }) => body.chat_id === person)).toHaveLength(
        posts.filter(({ owner }) => owner === `telegram/${person}`).length,
      );
    // Each message is in its conversation, or it came right before a stop. Then it waits there for the next question.
    const said = await client<{ text: string }[]>`
    select e.message::text as text from entries e join tasks t on t.id = e.thread_id
    where t.owner like 'telegram/%' and e.message->>'role' = 'user'
    union all select i.text from inbox i join runs r on r.id = i.run_id where r.status = 'stopped'`;
    const found = said.flatMap(({ text }) => /Message \d of \d+/.exec(text) ?? []);
    expect(found.toSorted()).toEqual(given.map((one) => one.message.text!).toSorted());
  },
  60_000,
);
