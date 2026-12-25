// Slack is `emulate` from Vercel Labs here: it knows rights, conversations and files, and presses buttons with Slack's
// signature. Only messages that arrive are made below, because the published version doesn't send those to an app.
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import { createEmulator, type Emulator } from "emulate";
import { db, noted, parts } from "../../app.fake.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "../chat/tables.server.ts";
import { tasks } from "../tasks/tables.server.ts";
import { usage } from "../usage/tables.server.ts";
import { toSlack } from "./format.ts";
import { openSlack, SLACK_PATH } from "./slack.server.ts";
import { channelPosts, channelTasks } from "./tables.server.ts";

const [BOT, ADA, EVE] = ["xoxb-a-token-that-must-stay-secret", "xoxp-ada", "xoxp-eve"];
const SIGNING = "a-secret-only-for-this-test";
type Bot = Awaited<ReturnType<typeof openSlack>>;
let slack: Emulator;
let bot: Bot;
const door = Bun.serve({ port: 0, fetch: (request) => bot.answer(request) });
const address = new URL(SLACK_PATH, door.url).href;

type Answer = { ok: boolean; error?: string } & Record<string, unknown>;
async function call(method: string, token: string, body: object): Promise<Answer> {
  const response = await fetch(`${slack.url}/${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as Answer;
}

/** The rights that the README asks for, and no more. */
const SCOPES = ["chat:write", "im:write", "im:history", "files:write"];
const ids = { ada: "", eve: "", room: "", other: "" };
beforeAll(async () => {
  const everything = [...SCOPES, "im:read", "users:read"];
  slack = await createEmulator({
    service: "slack",
    port: 20_000 + Math.floor(Math.random() * 20_000),
    seed: {
      slack: {
        users: [{ name: "ada" }, { name: "eve" }],
        signing_secret: SIGNING,
        strict_scopes: true,
        oauth_apps: [
          {
            app_id: "A1",
            client_id: "1.1",
            client_secret: "x",
            name: "Agents",
            redirect_uris: [],
            bot_name: "agents",
            bot_id: "BAGENTS",
            bot_user_id: "UAGENTS",
            scopes: SCOPES,
            interactivity_url: address,
          },
        ],
        tokens: [
          {
            token: BOT,
            type: "bot",
            app_id: "A1",
            client_id: "1.1",
            user_id: "UAGENTS",
            bot_id: "BAGENTS",
            bot_user_id: "UAGENTS",
            scopes: SCOPES,
          },
          { token: ADA, type: "user", user: "ada", scopes: everything },
          { token: EVE, type: "user", user: "eve", scopes: everything },
        ],
      },
    },
  });
  for (const [name, token] of [
    ["ada", ADA],
    ["eve", EVE],
  ] as const)
    ids[name] = String((await call("api/auth.test", token, {})).user_id);
  const open = async (users: string) =>
    ((await call("api/conversations.open", BOT, { users })).channel as { id: string }).id;
  [ids.room, ids.other] = [await open(ids.ada), await open(ids.eve)];
});
afterAll(async () => {
  await slack.close();
  await door.stop(true);
});

const start = (agent = "plain", more: object = {}, reach = parts.db) =>
  openSlack(
    {
      token: BOT,
      signing: SIGNING,
      api: `${slack.url}/api/`,
      allow: [ids.ada],
      agent,
      dollars: 5,
      works: false,
      ...more,
    },
    { ...parts, db: reach },
  );
/** From when on a test looks at the conversation. */
let since = "0";
beforeEach(async () => {
  await db.delete(user);
  await db.delete(usage);
  noted.length = 0;
  since = String((await call("api/chat.postMessage", ADA, { channel: ids.room, text: "A test begins" })).ts);
  bot = await start();
});

let count = 1000;
const event = (text: string, more: object = {}) => ({
  type: "event_callback",
  team_id: "T1",
  api_app_id: "A1",
  event_id: `Ev${++count}`,
  event_time: 1,
  event: {
    type: "message",
    channel_type: "im",
    channel: ids.room,
    user: ids.ada,
    ts: `${count}.000100`,
    event_ts: `${count}.000100`,
    text,
    ...more,
  },
});
/** Brings something as Slack does, and gives the number of the answer. */
async function arrives(what: object, { secret = SIGNING, age = 0 } = {}) {
  const body = JSON.stringify(what);
  const time = String(Math.floor(Date.now() / 1000) - age);
  const signature = `v0=${createHmac("sha256", secret).update(`v0:${time}:${body}`).digest("hex")}`;
  const headers = {
    "content-type": "application/json",
    "x-slack-request-timestamp": time,
    "x-slack-signature": signature,
  };
  const response = await fetch(address, { method: "POST", headers, body });
  return { status: response.status, text: await response.text() };
}
const write = (text: string, more: object = {}) => arrives(event(text, more));

interface Shown {
  ts: string;
  user: string;
  blocks?: { type: string; text?: string | { type: string; text: string }; elements?: { action_id: string }[] }[];
  files?: { name: string }[];
}
/** What the bot wrote in this test, the oldest first. */
async function shown(room = ids.room): Promise<Shown[]> {
  const { messages } = await call("api/conversations.history", room === ids.room ? ADA : EVE, { channel: room });
  return (messages as Shown[]).filter((one) => one.user === "UAGENTS" && one.ts > since).toReversed();
}
const words = (one: Shown | undefined) =>
  (one?.blocks ?? []).map(({ text }) => (typeof text === "string" ? text : (text?.text ?? ""))).join("");
/** Rounds until so many messages are there. */
async function rounds(many: number, room = ids.room) {
  for (let i = 0; i < 200; i++) {
    await bot.look();
    const found = await shown(room);
    if (found.length >= many) return found;
    await Bun.sleep(25);
  }
  throw new Error("It never came");
}
const press = (ts: string, action: string, who = ids.ada) =>
  call("_slack/simulate/block-actions", ADA, { channel: ids.room, message_ts: ts, action_id: action, user: who });

test("a message is a task, its answer comes back, and the next one belongs to the same conversation", async () => {
  expect(await write("Hello <https://example.com|there> &amp; so on")).toEqual({ status: 200, text: "" });
  const [answer] = await rounds(1);
  expect(answer!.blocks![0]!.type).toBe("markdown");
  expect(words(answer)).toContain("You wrote: Hello");
  expect(words(answer)).toContain("& so on");
  await write("And now?");
  expect(words((await rounds(2))[1])).toContain("And now?");
  expect(await db.select().from(channelTasks)).toMatchObject([{ owner: `slack/${ids.ada}`, listening: false }]);
  expect(await db.select().from(tasks)).toHaveLength(1);
  expect((await db.select().from(usage))[0]).toMatchObject({ labels: { agent: "plain", caller: "slack" } });
});

test("the same message again starts nothing, also when it comes twice at once", async () => {
  const one = event("Hello");
  for (const { status } of await Promise.all([arrives(one), arrives(one), arrives(one)])) expect(status).toBe(200);
  // Slack may count a second try as another event. The message is the same.
  await arrives({ ...one, event_id: "Ev-another" });
  expect(await db.select().from(tasks)).toHaveLength(1);
  await rounds(1);
  await arrives(one);
  await bot.look();
  expect(await shown()).toHaveLength(1);
});

test("while the database is away a message is refused, and Slack brings it again", async () => {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const one = event("Hello");
  let isAway = false;
  const reach = () => (isAway ? Promise.reject(new Error("The database is away")) : parts.db());
  bot = await start("plain", {}, reach);
  isAway = true;
  expect((await arrives(one)).status).toBe(503);
  isAway = false;
  quiet.mockRestore();
  expect((await arrives(one)).status).toBe(200);
  expect(await db.select().from(tasks)).toHaveLength(1);
});

test("only Slack gets in, and only people on the list, in a conversation of their own", async () => {
  expect((await arrives(event("Hello"), { secret: "another" })).status).toBe(401);
  // Somebody who has listened could bring it again much later.
  expect((await arrives(event("Hello"), { age: 600 })).status).toBe(401);
  expect((await fetch(address)).status).toBe(401);
  expect(await arrives({ type: "url_verification", challenge: "are you there" })).toEqual({
    status: 200,
    text: '{"challenge":"are you there"}',
  });
  await write("Hello", { user: ids.eve, channel: ids.other });
  const [told] = await rounds(1, ids.other);
  expect(words(told)).toContain(`Your id is ${ids.eve}`);
  await write("Hello", { channel_type: "channel", channel: "C1" });
  // Our own message, one that was changed, one that was taken back.
  await write("Hello", { bot_id: "BAGENTS", user: "UAGENTS" });
  await write("Hello", { subtype: "message_changed" });
  await write("Hello", { subtype: "message_deleted" });
  expect(await db.select().from(tasks)).toEqual([]);
});

test("a reply that also goes to the conversation is a message like any other", async () => {
  await write("Hello", { subtype: "thread_broadcast", thread_ts: "1.1" });
  expect(await db.select().from(tasks)).toHaveLength(1);
});

test("while a stop takes long, Slack is told to bring the words again", async () => {
  await write("Hello");
  await rounds(1);
  // Its server is gone, and doesn't let go for half a minute.
  await db.update(runs).set({ status: "working", stop: true, until: sql`now() + interval '1 minute'` });
  const blue = event("Blue instead");
  const began = Date.now();
  expect((await arrives(blue)).status).toBe(503);
  expect(Date.now() - began).toBeLessThan(3_000);
  await db.update(runs).set({ status: "stopped", stop: false, until: null });
  expect((await arrives(blue)).status).toBe(200);
  expect(words((await rounds(2))[1])).toContain("Blue instead");
}, 20_000);

test("a question has two buttons, only its person can press, and only once", async () => {
  bot = await start("clerk", { allow: [ids.ada, ids.eve] });
  await write("Note: buy *ink* &lt;!channel&gt;");
  const [question] = await rounds(1);
  expect(words(question)).toContain("write_note");
  // Exactly as it is, so that it can't look like another one.
  expect(
    question!.blocks!.slice(0, -1).every(({ text }) => typeof text === "object" && text.type === "plain_text"),
  ).toBe(true);
  expect(question!.blocks!.at(-1)!.elements!.map((one) => one.action_id)).toEqual(["yes", "no"]);
  // Somebody else brings the same button, with their own name on it.
  const [post] = await db.select().from(channelPosts);
  const actions = [{ type: "button", action_id: "yes", value: String(post!.n) }];
  const foreign = {
    type: "block_actions",
    team: { id: "T1" },
    user: { id: ids.eve },
    channel: { id: ids.other },
    message: { ts: "1.1" },
    container: { channel_id: ids.other, message_ts: "1.1" },
    actions,
  };
  expect((await arrives(foreign)).status).toBe(200);
  expect(noted).toEqual([]);
  expect(await press(question!.ts, "yes")).toMatchObject({ ok: true });
  await rounds(2);
  expect(noted).toHaveLength(1);
  for (let i = 0; i < 40 && !words((await shown())[0]).includes("You said yes."); i++) await Bun.sleep(25);
  const [decided] = await shown();
  expect(words(decided)).toContain("You said yes.");
  // The buttons are gone.
  expect(decided!.blocks!.some(({ type }) => type === "actions")).toBe(false);
  const late = { ...foreign, user: { id: ids.ada }, channel: { id: ids.room } };
  expect((await arrives({ ...late, actions: [{ ...actions[0], action_id: "no" }] })).status).toBe(200);
  expect(noted).toHaveLength(1);
});

test("a question that is too long to read here can only get a no", async () => {
  bot = await start("clerk");
  await write(`Note: ${"ink ".repeat(1_000)}`);
  const [question] = await rounds(1);
  expect(question!.blocks!.at(-1)!.elements!.map((one) => one.action_id)).toEqual(["no"]);
});

test("!new starts something new, !stop ends what runs, and a slash is only a sign", async () => {
  await write("One");
  await rounds(1);
  await write("!new Slowly count to a hundred");
  expect(await db.select().from(channelTasks)).toHaveLength(2);
  while (!(await db.select().from(runs)).some((run) => run.lease)) await Bun.sleep(10);
  await write("!stop");
  expect(words((await rounds(2)).at(-1))).toContain("Stopped.");
  await write("!stop");
  const help = event("!help");
  for (let i = 0; i < 2; i++) await arrives(help);
  const all = (await rounds(4)).map((one) => words(one)).join("\n");
  expect(all).toContain("Nothing is running.");
  expect(all).toContain("until you send !new. !stop ends");
  await write("/new");
  expect(words((await rounds(5)).at(-1))).toContain("/new");
});

test("a long answer comes as a file", async () => {
  await write("Hello");
  await rounds(1);
  await db.update(channelPosts).set({ state: "todo", kind: "file", text: "Long ".repeat(4_000) });
  await now();
  const all = await rounds(2);
  expect(all.at(-1)!.files).toMatchObject([{ name: "answer.md" }]);
});

/** Slack as it is on a bad day. */
async function onBadDay(answers: (() => Response)[], work: () => Promise<void>) {
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const seen: string[] = [];
  const bad = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      const body = await request.text();
      if (pathname.endsWith("chat.postMessage")) {
        seen.push(new URLSearchParams(body).get("blocks") ?? "");
        const answer = answers.shift();
        if (answer) return answer();
      }
      const headers = {
        authorization: request.headers.get("authorization")!,
        "content-type": request.headers.get("content-type")!,
      };
      return fetch(`${slack.url}${pathname}`, { method: "POST", headers, body });
    },
  });
  try {
    bot = await start("plain", { api: new URL("/api/", bad.url).href });
    await work();
    for (const one of quiet.mock.calls) expect(one.join(" ")).not.toContain("xoxb");
    return seen;
  } finally {
    quiet.mockRestore();
    await bad.stop(true);
  }
}
const now = () => db.update(channelPosts).set({ after: sql`now() - interval '1 second'` });
const posted = async () => (await db.select().from(channelPosts))[0];
async function first(state: { tries: number }) {
  for (let i = 0; i < 200 && ((await posted())?.tries ?? 0) < state.tries; i++) {
    await bot.look();
    await Bun.sleep(25);
  }
  return posted();
}

test("busy and away: it waits as long as it is told, and tries again", async () => {
  const answers = [
    () => Response.json({ ok: false, error: "ratelimited" }, { status: 429, headers: { "retry-after": "30" } }),
    () => new Response("<html>Bad gateway</html>", { status: 502 }),
    () => Response.json({ ok: false, error: "internal_error" }),
  ];
  await onBadDay(answers, async () => {
    await write("Hello");
    const post = await first({ tries: 1 });
    expect(post).toMatchObject({ state: "todo", tries: 1 });
    expect(post!.after.getTime() - Date.now()).toBeGreaterThan(20_000);
    for (let i = 0; i < 3; i++) {
      await now();
      await bot.look();
    }
    expect(await posted()).toMatchObject({ state: "done", tries: 4 });
  });
  expect(await shown()).toHaveLength(1);
});

test("what never works is given up, and blocks that Slack doesn't take become plain text", async () => {
  await onBadDay([() => Response.json({ ok: false, error: "user_disabled" })], async () => {
    await write("Hello");
    expect(await first({ tries: 1 })).toMatchObject({ state: "failed" });
  });
  await db.delete(user);
  const seen = await onBadDay([() => Response.json({ ok: false, error: "invalid_blocks" })], async () => {
    await write("Hello");
    expect(await first({ tries: 1 })).toMatchObject({ state: "done" });
  });
  expect(seen[0]).toContain('"markdown"');
  expect(seen[1]).toContain('"plain_text"');
});

test("an answer can't call everybody, open a picture or hide where a link leads", () => {
  expect(toSlack("Hey <!channel> and <@U1>, 1 < 2")).toBe("Hey <\u200b!channel> and <\u200b@U1>, 1 < 2");
  expect(toSlack("&lt;!channel&gt; &#60;!here>")).toBe("<\u200b!channel&gt; <\u200b!here>");
  expect(toSlack("<https://evil.example|good.example>")).toBe("<\u200bhttps://evil.example|good.example>");
  expect(toSlack("See [the bank](https://evil.example/a)")).toBe(
    "See [the bank](https://evil.example/a) (evil.example)",
  );
  expect(toSlack("[good.example](https://good.example/)")).toBe("[good.example](https://good.example/)");
  expect(toSlack("![x](https://evil.example/?q=secret)")).toBe("[x](https://evil.example/?q=secret) (evil.example)");
  expect(toSlack("[a](javascript:alert)")).toBe("a (javascript:alert)");
  expect(toSlack("[a][b]\n\n[b]: https://evil.example")).toBe("[a]\\[b]\n\n[b]\\: https://evil.example");
  expect(toSlack("Use [`run`](https://evil.example/)")).toBe("Use [run](https://evil.example/) (evil.example)");
});

test("code stays as it is", () => {
  const same = "Run `a <b>` and\n```ts\n[x](y) <!here>\n  `` ` ``\n```\nDone";
  expect(toSlack(same)).toBe(same);
  expect(toSlack("1. First\n   ~~~sh\n   ls <a>\n   ~~~\n2. Then")).toBe("1. First\n```sh\n   ls <a>\n```\n2. Then");
  expect(toSlack("```\nIt was cut off")).toBe("```\nIt was cut off\n```");
  expect(toSlack("With ``a`b`` in it")).toBe("With `a'b` in it");
});

test("nothing that only looks like code gets through", () => {
  const bad = "[good.example](https://evil.example/p) <!channel> ![a](https://evil.example/p)";
  for (const given of [
    `!${bad}`,
    `!!${bad}`,
    `[![a](https://evil.example/p) ${bad}`,
    `\`\`x\` ${bad}\``,
    `\\\` ${bad} \``,
    `\`\`\`x\`\n${bad}\n\`\`\``,
    `\`\`\`\`\n\`\`\`\n\`\`\`\`\n${bad}\n\`\`\``,
    `~~~\n\`\`\`\n~~~\n${bad}\n\`\`\``,
    `> \`\`\`\n${bad}\n> \`\`\``,
    `\`\`\`\n\`\`\`\`x\n\`\`\`\n${bad}`,
  ]) {
    const made = toSlack(given);
    // Read it the strictest way: only our own two forms of code count, and all of them are whole.
    const lines = made.split("\n");
    expect(lines.filter((line) => line.includes("```")).every((line) => /^```[\w+#.-]*$/.test(line))).toBe(true);
    expect(lines.filter((line) => line.startsWith("```")).length % 2).toBe(0);
    const text = made.replace(/^```[^]*?^```$/gm, "").replace(/(?<!\\)`[^`\n]+`/g, "");
    expect(text).not.toContain("`");
    expect(text).not.toMatch(/!\[|<\S(?<!<\u200b)/);
    for (const [, host] of text.matchAll(/\]\(https:\/\/evil\.example\/p\)(.{0,15})/g))
      expect(host).toBe(" (evil.example)");
  }
});
