import { afterAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { db, noted, parts } from "../../app.fake.ts";
import { user } from "../account/tables.server.ts";
import { callers } from "../callers/tables.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { operations } from "../runs/tables.server.ts";
import { tasks } from "../tasks/tables.server.ts";
import { usage } from "../usage/tables.server.ts";
import { collect } from "./outbox.server.ts";
import { channelPosts, channelTasks } from "./tables.server.ts";
import { openTelegram, receive } from "./telegram.server.ts";
import type { Listener } from "../../server/listen.server.ts";
import type { Speaker } from "../../server/speak.server.ts";

import { fakeTelegram, message, press } from "./telegram.fake.ts";

const TOKEN = "123:a-token-that-must-stay-secret";
const ADA = 42;
const bots = fakeTelegram(TOKEN);
afterAll(() => bots.stop());

const open = (agent = "plain", more: object = {}) =>
  openTelegram(
    {
      token: TOKEN,
      api: bots.url,
      allow: [ADA, 43],
      agent,
      dollars: 5,
      address: "https://agents.example",
      secret: "a-secret-only-for-this-test",
      works: false,
      ...more,
    },
    parts,
  );
type Bot = Awaited<ReturnType<typeof open>>;
const desk = (agent = "plain") => ({
  channel: "telegram",
  bot: "123",
  sign: "/" as const,
  allow: new Set([String(ADA), "43"]),
  agent: parts.agents.get(agent)!,
  poke: parts.poke,
});
const last = async () =>
  (
    await db
      .select()
      .from(channelTasks)
      .orderBy(sql`${channelTasks.createdAt} desc`)
  ).map((one) => one.task);
const texts = () => bots.sent.filter(({ method }) => method === "sendMessage").map(({ body }) => String(body.text));
/** Rounds until so many messages went out. */
async function rounds(bot: Bot, count: number) {
  for (let i = 0; i < 300 && texts().length < count; i++) {
    await bot.look();
    await Bun.sleep(20);
  }
  expect(texts()).toHaveLength(count);
}
beforeEach(async () => {
  await db.delete(user);
  await db.delete(usage);
  // What the start of a bot does.
  await db.insert(callers).values({ name: "telegram", may: [], dollars: 5 });
  bots.clear();
});

test("a message is a task, its answer comes back, and the next one belongs to the same conversation", async () => {
  const bot = await open();
  expect(await receive(db, desk(), message("Hello"))).toMatchObject([{ method: "sendChatAction", chat_id: ADA }]);
  await rounds(bot, 1);
  expect(bots.sent[0]).toMatchObject({
    method: "setWebhook",
    body: { url: "https://agents.example/channels/telegram", allowed_updates: ["message", "callback_query"] },
  });
  expect(texts()[0]).toContain("You wrote: Hello");
  expect(bots.sent.at(-1)!.body).toMatchObject({
    chat_id: ADA,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
  });
  await receive(db, desk(), message("And now?"));
  await rounds(bot, 2);
  expect(texts()[1]).toContain("And now?");
  expect(await last()).toHaveLength(1);
  // Nobody waits any more, so nothing is looked at.
  await bot.look();
  expect(await collect(db, "telegram")).toEqual([]);
  expect((await db.select().from(channelTasks))[0]).toMatchObject({ listening: false });
  const [book] = await db.select().from(usage);
  expect(book).toMatchObject({ labels: { agent: "plain", caller: "telegram" } });
});

test("the same message again starts nothing, also when it comes twice at once", async () => {
  const one = message("Hello");
  const two = message("More words");
  await Promise.all([receive(db, desk(), one), receive(db, desk(), one)]);
  await receive(db, desk(), two);
  await Promise.all([receive(db, desk(), one), receive(db, desk(), two)]);
  const bot = await open();
  for (let i = 0; i < 20; i++) {
    await bot.look();
    await Bun.sleep(20);
  }
  expect(await db.select().from(tasks)).toHaveLength(1);
  expect(texts().filter((text) => text.includes("Hello") && !text.includes("More words")).length).toBeLessThanOrEqual(
    1,
  );
  expect(texts().filter((text) => text.includes("More words"))).toHaveLength(1);
});

test("only Telegram gets in, and only people on the list, in a chat of their own", async () => {
  const bot = await open();
  await bot.look();
  const password = String(bots.sent[0]!.body.secret_token);
  const ask = (secret: string, body: unknown) =>
    bot.answer(
      new Request("http://service/channels/telegram", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": secret },
        body: JSON.stringify(body),
      }),
    );
  expect((await ask("", message("Hello"))).status).toBe(401);
  expect((await ask(password.replace(/.$/, "x"), message("Hello"))).status).toBe(401);
  expect(await (await ask(password, message("Hello", 99))).text()).toBe("");
  expect(await (await ask(password, message("/start", 99))).json()).toMatchObject({
    method: "sendMessage",
    text: expect.stringContaining("Your number is 99") as string,
  });
  expect((await ask(password, message("Hi all", ADA, { chat: { id: -5, type: "group" } }))).status).toBe(200);
  expect((await ask(password, "nonsense")).status).toBe(200);
  expect(await db.select().from(tasks)).toEqual([]);
  expect(await (await ask(password, message("Hello"))).json()).toMatchObject({ method: "sendChatAction" });
  expect(await db.select().from(tasks)).toHaveLength(1);
});

test("when the database is away Telegram hears it, and sends the message again", async () => {
  const bot = await openTelegram(
    {
      token: TOKEN,
      api: bots.url,
      allow: [ADA],
      agent: "plain",
      dollars: 5,
      secret: "x".repeat(32),
      works: false,
      address: "https://a.example",
    },
    parts,
  );
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const broken = spyOn(db, "transaction").mockImplementationOnce(() =>
    Promise.reject(new Error("The database is away")),
  );
  const { createHmac } = await import("node:crypto");
  const secret = createHmac("sha256", "x".repeat(32)).update("telegram").digest("hex");
  const body = JSON.stringify(message("Hello"));
  const ask = () =>
    bot.answer(
      new Request("http://s/channels/telegram", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": secret },
        body,
      }),
    );
  expect((await ask()).status).toBe(503);
  expect((await ask()).status).toBe(200);
  broken.mockRestore();
  quiet.mockRestore();
  expect(await db.select().from(tasks)).toHaveLength(1);
});

test("a yes comes from a button, only from the person who was asked, and only once", async () => {
  const bot = await open("clerk");
  await receive(db, desk("clerk"), message("Note: buy <ink>"));
  await rounds(bot, 1);
  const { body } = bots.sent.at(-1)!;
  expect(body.text).toContain("write_note");
  expect(body.text).toContain("buy <ink>");
  expect(body.parse_mode).toBeUndefined();
  const [[yes, no]] = (body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard as [
    [{ callback_data: string }, { callback_data: string }],
  ];
  expect(await receive(db, desk("clerk"), press(yes.callback_data, 43))).toMatchObject([
    { text: "This question isn't there any more" },
  ]);
  expect(await receive(db, desk("clerk"), press(yes.callback_data, 99))).toMatchObject([
    { text: "This question isn't there any more" },
  ]);
  expect(noted).toEqual([]);
  expect(await receive(db, desk("clerk"), press(yes.callback_data))).toMatchObject([
    { method: "answerCallbackQuery", text: "Yes" },
    { method: "editMessageText", message_id: 7, text: expect.stringContaining("You said yes.") as string },
  ]);
  await rounds(bot, 2);
  expect(noted).toHaveLength(1);
  expect(await receive(db, desk("clerk"), press(no.callback_data))).toMatchObject([
    { text: "That is decided already, or it is too late" },
  ]);
  expect(noted).toHaveLength(1);
});

test("a helper's question reaches the chat, and other words wait until it is decided", async () => {
  const bot = await open("lead");
  await receive(db, desk("lead"), message("Ask clerk: note: buy paper"));
  await rounds(bot, 1);
  expect(texts()[0]).toContain("buy paper");
  expect(await receive(db, desk("lead"), message("And be quick"))).toMatchObject([
    { method: "sendMessage", text: expect.stringContaining("still waits for your yes or no") as string },
  ]);
  const [post] = await db.select().from(channelPosts);
  await receive(db, desk("lead"), press(`n:${post!.n}`));
  await rounds(bot, 2);
  expect(texts()[1]).toContain("And be quick");
  expect(noted).toEqual([]);
});

test("whoever is no longer on the list can't say yes any more", async () => {
  const bot = await open("clerk");
  await receive(db, desk("clerk"), message("Note: buy ink"));
  await rounds(bot, 1);
  const [post] = await db.select().from(channelPosts);
  const without = { ...desk("clerk"), allow: new Set(["43"]) };
  expect(await receive(db, without, press(`y:${post!.n}`))).toMatchObject([
    { text: "This question isn't there any more" },
  ]);
  expect(await db.select().from(operations)).toMatchObject([{ status: "asked" }]);
});

test("two helpers who ask with the same id are two questions", async () => {
  const bot = await open("lead");
  await receive(db, desk("lead"), message("Ask clerk: note: buy ink. Ask clerk: note: buy paper"));
  await rounds(bot, 2);
  const posts = await db.select().from(channelPosts);
  expect(new Set(posts.map((post) => post.task)).size).toBe(2);
  const [post] = posts;
  const { n: _, state: __, ...same } = post!;
  // Models of some providers begin to count anew in each conversation.
  const other = posts[1]!.task;
  await db.delete(channelPosts).where(eq(channelPosts.task, other));
  const again = db
    .insert(channelPosts)
    .values({ ...same, task: other })
    .onConflictDoNothing()
    .returning();
  expect(await again).toHaveLength(1);
  const twice = db.insert(channelPosts).values(same).onConflictDoNothing().returning();
  expect(await twice).toHaveLength(0);
});

const states = async () => (await db.select().from(runs).orderBy(runs.createdAt)).map((run) => run.status);
test("a command that comes again does nothing again", async () => {
  await receive(db, desk(), message("Slowly count to a hundred"));
  const stop = message("/stop");
  const renew = message("/new");
  expect(await receive(db, desk(), stop)).toEqual([]);
  expect(await receive(db, desk(), renew)).toHaveLength(1);
  await receive(db, desk(), message("Slowly count to a thousand"));
  expect(await receive(db, desk(), stop)).toEqual([]);
  expect(await receive(db, desk(), renew)).toEqual([]);
  while ((await states()).includes("working")) await Bun.sleep(50);
  // The second one was left alone.
  expect(await states()).toEqual(["stopped", "done"]);
  await receive(db, desk(), message("And then?"));
  expect(await last()).toHaveLength(2);
});

const newest = async () =>
  (
    await db
      .select()
      .from(runs)
      .orderBy(sql`${runs.seq} desc`)
  )[0];
test("what somebody writes right after /stop gets an answer", async () => {
  const bot = await open();
  await receive(db, desk(), message("Slowly count to a hundred"));
  while (!(await newest())!.lease) await Bun.sleep(10);
  await receive(db, desk(), message("/stop"));
  await receive(db, desk(), message("Blue instead"));
  while (!texts().some((text) => text.includes("Blue instead"))) {
    await bot.look();
    await Bun.sleep(20);
  }
  // A server that is gone doesn't let go for half a minute.
  const until = sql`now() + interval '1 minute'`;
  await db
    .update(runs)
    .set({ status: "working", stop: true, until })
    .where(eq(runs.seq, (await newest())!.seq));
  expect(await receive(db, desk(), message("Green instead"))).toMatchObject([
    { text: expect.stringContaining("again in a moment") as string },
  ]);
});

test("whoever writes something else instead of a yes has said no", async () => {
  const bot = await open("clerk");
  await receive(db, desk("clerk"), message("Note: buy ink"));
  await rounds(bot, 1);
  await receive(db, desk("clerk"), message("Never mind, hello"));
  await rounds(bot, 2);
  expect(texts()[1]).toContain("Never mind");
  expect(noted).toEqual([]);
});

test("a question that is too long to read here can only get a no", async () => {
  const bot = await open("clerk");
  await receive(db, desk("clerk"), message(`Note: ${"ink ".repeat(1_000)}`));
  await rounds(bot, 1);
  const { body } = bots.sent.at(-1)!;
  expect(String(body.text).length).toBeLessThanOrEqual(4_096);
  expect(body.reply_markup).toEqual({
    inline_keyboard: [[{ text: "No", callback_data: expect.stringMatching(/^n:\d+$/) as string }]],
  });
});

test("/new starts something new, /stop ends what runs, and words that somebody else wrote are marked", async () => {
  const bot = await open();
  await receive(db, desk(), message("One"));
  await rounds(bot, 1);
  expect(await receive(db, desk(), message("/new"))).toMatchObject([
    { text: expect.stringContaining("new") as string },
  ]);
  await receive(db, desk(), message("Two", ADA, { forward_origin: { type: "hidden_user" } }));
  await receive(db, desk(), message("/new Slowly count to a hundred"));
  const all = await last();
  expect(all).toHaveLength(3);
  const [row] = await db.select().from(threads).where(eq(threads.id, all[1]!));
  expect(row!.strangers).toBe(true);
  expect((await db.select().from(threads).where(eq(threads.id, all[0]!)))[0]!.strangers).toBe(false);
  await receive(db, desk(), message("/stop"));
  await rounds(bot, 3);
  expect(texts().at(-1)).toContain("Stopped.");
  expect(await receive(db, desk(), message("/stop"))).toMatchObject([{ text: "Nothing is running." }]);
  expect(await receive(db, desk(), message(undefined))).toMatchObject([{ text: "I can only read text." }]);
});

test("a changed agent begins a new conversation, and so does one whose money is gone", async () => {
  await receive(db, desk(), message("One"));
  const changed = { ...desk(), agent: { ...parts.agents.get("plain")!, version: "2" } };
  await receive(db, changed, message("Two"));
  expect(await last()).toHaveLength(2);
  const bot = await open("poor");
  await receive(db, desk("poor"), message("Three"));
  await rounds(bot, 3);
  expect(texts().at(-1)).toContain("Your next message starts a new one");
  await receive(db, desk("poor"), message("Four"));
  expect(await last()).toHaveLength(4);
});

const wait = (seconds: number) =>
  db
    .update(channelPosts)
    .set({ after: sql`now() - interval '1 second' * ${seconds}` })
    .where(eq(channelPosts.state, "todo"));
const ended = async (text: string) => {
  await receive(db, desk(), message(text));
  const [task] = await last();
  for (let i = 0; i < 200; i++) {
    await collect(db, "telegram");
    if ((await db.select().from(channelPosts)).length) return task!;
    await Bun.sleep(20);
  }
  throw new Error("It never ended");
};

test("busy, away and blocked: it waits as long as it is told, tries again, and gives up", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const bot = await open();
  await ended("Hello");
  bots.answers = [
    { ok: false, error_code: 429, description: "Too Many Requests", parameters: { retry_after: 30 } },
    { ok: false, error_code: 502, description: "Bad Gateway" },
  ];
  await bot.look();
  await bot.look();
  // Two rounds and one message: it was told to wait for half a minute.
  expect(texts()).toHaveLength(1);
  const [post] = await db.select().from(channelPosts);
  expect(post).toMatchObject({ state: "todo", tries: 1 });
  expect(post!.after.getTime() - Date.now()).toBeGreaterThan(20_000);
  await wait(1);
  await bot.look();
  await wait(1);
  await bot.look();
  expect(texts()).toHaveLength(3);
  expect((await db.select().from(channelPosts))[0]).toMatchObject({ state: "done", tries: 3 });

  await receive(db, desk(), message("Again"));
  bots.answers = [{ ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }];
  await rounds(bot, 4);
  expect((await db.select().from(channelPosts).orderBy(channelPosts.n)).at(-1)).toMatchObject({ state: "failed" });
  for (const call of quiet.mock.calls) expect(call.join(" ")).not.toContain("a-token");
  quiet.mockRestore();
});

test("while Telegram is away nothing is given up, only after a day", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const bot = await open();
  await ended("Hello");
  for (let i = 0; i < 12; i++) {
    bots.answers = [{ ok: false, error_code: 502, description: "Bad Gateway" }];
    await bot.look();
    const [post] = await db.select().from(channelPosts);
    expect(post!.state).toBe("todo");
    // It asks less and less often, and never forgets it for longer than ten minutes.
    expect(post!.after.getTime() - Date.now()).toBeLessThanOrEqual(600_000);
    await wait(1);
  }
  await db.update(channelPosts).set({ createdAt: sql`now() - interval '25 hours'` });
  bots.answers = [{ ok: false, error_code: 502, description: "Bad Gateway" }];
  await bot.look();
  expect((await db.select().from(channelPosts))[0]).toMatchObject({ state: "failed" });
  quiet.mockRestore();
});

test("tags that Telegram doesn't take become plain text", async () => {
  const bot = await open();
  await ended("**Hello**");
  bots.answers = [{ ok: false, error_code: 400, description: "Bad Request: can't parse entities" }];
  await bot.look();
  expect(bots.sent.at(-1)!.body.parse_mode).toBeUndefined();
  expect(texts()).toHaveLength(2);
  expect((await db.select().from(channelPosts))[0]).toMatchObject({ state: "done" });
});

test("a server that dies while it sends: another one sends it a minute later, and what came behind it waits", async () => {
  await ended("Hello");
  // As if it had been taken by a server that is gone.
  await db.update(channelPosts).set({ after: sql`now() + interval '1 minute'`, tries: 1 });
  await receive(db, desk(), message("Second"));
  const [task] = await last();
  while (!(await db.select().from(channelPosts)).some((post) => post.text.includes("Second"))) {
    await collect(db, "telegram");
    await Bun.sleep(20);
  }
  const [one, two] = [await open(), await open()];
  await Promise.all([one.look(), two.look()]);
  expect(texts()).toEqual([]);
  await db.update(channelPosts).set({ after: sql`now()` });
  await Promise.all([one.look(), two.look()]);
  expect(texts()).toHaveLength(1);
  expect(texts()[0]).toContain("Hello");
  await rounds(one, 2);
  expect(texts()[1]).toContain("Second");
  expect(task).toBeDefined();
});

test("a very long answer is a file", async () => {
  const bot = await open();
  const task = await ended("Hello");
  await db.update(channelPosts).set({ kind: "file", text: "long ".repeat(9_000) });
  await bot.look();
  const { method, body } = bots.sent.at(-1)!;
  expect(method).toBe("sendDocument");
  expect(await (body.document as File).text()).toHaveLength(45_000);
  expect(body).toMatchObject({ chat_id: String(ADA) });
  expect(task).toBeDefined();
});

test("without an address the service asks for news itself, and nobody is held up by a message that fails", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  await db.execute(sql`create function no() returns trigger language plpgsql as $$ begin raise 'no'; end $$`);
  await db.execute(
    sql`create trigger no before insert on owners for each row when (new.id = 'telegram/43') execute function no()`,
  );
  bots.news = [message("Poison", 43), message("Hello")];
  const bot = await open("plain", { address: undefined, works: true });
  for (let i = 0; i < 200 && !texts().length; i++) await Bun.sleep(50);
  await bot.stop();
  await db.execute(sql`drop function no() cascade`);
  expect(quiet.mock.calls.filter(([error]) => error instanceof Error)).toHaveLength(5);
  quiet.mockRestore();
  expect(bots.sent[0]!.method).toBe("deleteWebhook");
  expect(texts()).toEqual([expect.stringContaining("Hello") as string]);
});

test("a database that only reads is away too", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const settings = { token: TOKEN, api: bots.url, allow: [ADA], agent: "plain", dollars: 5, secret: "s", works: true };
  const bot = await openTelegram(settings, parts);
  while (!bots.sent.length) await Bun.sleep(20);
  await db.execute(sql`set default_transaction_read_only = on`);
  bots.news = [message("Hello")];
  await Bun.sleep(7_500);
  await db.execute(sql`set default_transaction_read_only = off`);
  for (let i = 0; i < 100 && !texts().length; i++) await Bun.sleep(50);
  await bot.stop();
  quiet.mockRestore();
  expect(texts()).toEqual([expect.stringContaining("Hello") as string]);
}, 20_000);

test("many who wait for a yes don't keep a new answer from going out", async () => {
  await db.insert(user).values({ id: "telegram/43", caller: "telegram" });
  await db.execute(
    sql`insert into threads (id, user_id, title, model, instructions) select gen_random_uuid(), 'telegram/43', 'Old', 'm', '' from generate_series(1, 210)`,
  );
  await db.execute(
    sql`insert into channel_tasks (task, owner, created_at, looked_at) select id, user_id, now() - interval '1 day', now() - interval '1 day' from threads`,
  );
  const bot = await open();
  await receive(db, desk(), message("Hello"));
  await rounds(bot, 1);
  expect(texts()[0]).toContain("Hello");
});

test("while the database is away, a message waits at Telegram, however long that takes", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  let isAway = false;
  const away = () => (isAway ? Promise.reject(new Error("The database is away")) : Promise.resolve(db));
  const settings = { token: TOKEN, api: bots.url, allow: [ADA], agent: "plain", dollars: 5, secret: "s", works: true };
  const bot = await openTelegram(settings, { ...parts, db: away });
  while (!bots.sent.length) await Bun.sleep(20);
  isAway = true;
  bots.news = [message("Hello")];
  await Bun.sleep(7_500);
  isAway = false;
  for (let i = 0; i < 100 && !texts().length; i++) await Bun.sleep(50);
  await bot.stop();
  quiet.mockRestore();
  expect(texts()).toEqual([expect.stringContaining("Hello") as string]);
}, 20_000);

const says = (text: string, heard: unknown[] = []): Listener => ({
  id: "ear",
  price: 0.36,
  hear: async (sound, languages) => (heard.push([await sound.text(), sound.type, languages]), { text, seconds: 10 }),
});
const voice = (more: object = {}) => message(undefined, ADA, { voice: { file_id: "f1", duration: 10, ...more } });

test("what somebody says is written down, shown to them, and answered as text and as sound", async () => {
  const [heard, spoken]: [unknown[], string[]] = [[], []];
  const speaker: Speaker = {
    id: "mouth",
    price: 40,
    say: (text) => (spoken.push(text), Promise.resolve(new TextEncoder().encode("sound").buffer)),
  };
  const bot = await open("plain", {
    listener: says("What about **ink**?", heard),
    speaker,
    address: undefined,
    works: true,
  });
  const said = voice();
  Object.assign(said.message.from, { language_code: "de-AT" });
  bots.news = [said, said];
  await rounds(bot, 2);
  for (let i = 0; i < 100 && !bots.sent.some(({ method }) => method === "sendVoice"); i++) await Bun.sleep(50);
  await bot.stop();
  expect(heard).toEqual([["the sound of a voice", "audio/ogg", ["de"]]]);
  expect(texts()[0]).toBe("I heard: “What about **ink**?”");
  expect(texts()[1]).toContain("You wrote: What about");
  const { body } = bots.sent.find(({ method }) => method === "sendVoice")!;
  expect(await (body.voice as File).text()).toBe("sound");
  expect(spoken).toHaveLength(1);
  expect(spoken[0]).not.toContain("*");
  const books = await db.select().from(usage).where(eq(usage.task, "voice"));
  expect(books.map(({ model, labels }) => `${model}, ${labels?.caller}`).toSorted()).toEqual([
    "ear, telegram",
    "mouth, telegram",
  ]);
});

const ears = (text: string) => ({
  service: says(text),
  speaks: false,
  fetch: () => Promise.resolve(new Blob(["x"])),
});

test("a voice message that is too long, empty or too expensive gets an answer, and no task", async () => {
  const sent = async (given: unknown, text = "Hello") =>
    (await receive(db, desk(), given, ears(text))).map((one) => String(one.text)).join("|");
  expect(await sent(voice({ duration: 301 }))).toMatch(/^[^|]*5 minutes[^|]*$/);
  expect(await sent(voice(), " ")).toMatch(/^[^|]*heard nothing[^|]*$/);
  await db.update(callers).set({ dollars: 0 });
  expect(await sent(voice())).toMatch(/^[^|]*money[^|]*$/);
  // Nobody listens to somebody who isn't on the list.
  expect(
    await receive(db, desk(), message(undefined, 99, { voice: { file_id: "f", duration: 1 } }), ears("Hi")),
  ).toEqual([]);
  expect(await last()).toEqual([]);
  // Without a service it says what it can.
  expect(await receive(db, desk(), voice())).toMatchObject([{ text: "I can only read text." }]);
});
