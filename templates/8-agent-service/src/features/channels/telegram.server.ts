import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { openRound, type Parts, type Post } from "./channel.server.ts";
import { toHtml } from "./format.ts";
import { decide, hear, isTooLong, ownerOf, shortened, type Desk } from "./inbox.server.ts";
import type { Sent } from "./outbox.server.ts";

export const TELEGRAM = "telegram";
const personOf = (owner: string) => Number(owner.slice(ownerOf(TELEGRAM, "").length));

/** What Telegram is told to do. */
export type Order = { method: string } & Record<string, unknown>;

const Person = z.object({ id: z.number() });
/** The fields that we use of what Telegram sends. */
const Update = z.object({
  update_id: z.number(),
  message: z.optional(
    z.object({
      chat: z.object({ id: z.number(), type: z.string() }),
      from: z.optional(Person),
      text: z.optional(z.string()),
      // Both say that somebody else wrote it.
      forward_origin: z.optional(z.unknown()),
      via_bot: z.optional(z.unknown()),
    }),
  ),
  callback_query: z.optional(
    z.object({
      id: z.string(),
      from: Person,
      data: z.optional(z.string()),
      message: z.optional(z.object({ message_id: z.number() })),
    }),
  ),
});

/** One message, or one press on a button. */
export async function receive(db: Db, desk: Desk, given: unknown): Promise<Order[]> {
  const { success, data } = Update.safeParse(given);
  if (!success) return [];
  const { message, callback_query: press } = data;
  if (press) {
    const { id, from, message: shown } = press;
    const [, sign, n] = /^([yn]):(\d{1,15})$/.exec(press.data ?? "") ?? [];
    const { say, text } = await decide(db, desk, {
      n: n ? Number(n) : NaN,
      person: String(from.id),
      yes: sign === "y",
    });
    const edit = { method: "editMessageText", chat_id: from.id, message_id: shown?.message_id, text };
    return [{ method: "answerCallbackQuery", callback_query_id: id, text: say }, ...(shown && text ? [edit] : [])];
  }
  // Only what one person says to the bot alone. In a group everybody would read the answers.
  if (!message?.from || message.chat.type !== "private") return [];
  const { text = "", chat, from } = message;
  const tell = (words: string): Order[] => [{ method: "sendMessage", chat_id: chat.id, text: words }];
  if (!desk.allow.has(String(from.id)))
    return /^\/start\b/.test(text)
      ? tell(`This bot doesn't know you. Your number is ${from.id}. Whoever runs it can add it to TELEGRAM_ALLOW.`)
      : [];
  const isForeign = message.forward_origin !== undefined || message.via_bot !== undefined;
  const { say, works } = await hear(db, desk, {
    id: String(data.update_id),
    person: String(from.id),
    text,
    isForeign,
  });
  if (say) return tell(say);
  return works ? [{ method: "sendChatAction", chat_id: chat.id, action: "typing" }] : [];
}

interface Settings {
  token: string;
  /** Where the Bot API is. */
  api: string;
  /** The people who may write, by their numbers. A name can be given to somebody else. */
  allow: number[];
  agent: string;
  /** For all of them together, in a day. */
  dollars: number;
  /** The address of this service. Without it nobody can call us, so we ask Telegram for news. */
  address?: string | undefined;
  /** The first key of the service. */
  secret: string;
  /** Whether this process works, or only answers. */
  works: boolean;
}

interface Answer {
  ok: boolean;
  result?: unknown;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number };
}

export const PATH = "/channels/telegram";
const NEWS = ["message", "callback_query"];
const TRIES = 5;

const complain = (what: string, { error_code: code, description }: Answer) =>
  console.error(`Telegram, ${what}: ${[code, description].filter(Boolean).join(" ")}`);

/** The bot. `answer` takes what Telegram sends to PATH, and `stop` lets what is going out finish. */
export async function openTelegram(settings: Settings, { db: getDb, agents, poke }: Parts) {
  const { token, api, address, secret, works, dollars } = settings;
  const agent = agents.get(settings.agent);
  if (!agent) throw new Error(`TELEGRAM_AGENT: there is no agent "${settings.agent}"`);
  const leave = new AbortController();
  const desk: Desk = {
    channel: TELEGRAM,
    bot: token.split(":")[0]!,
    sign: "/",
    allow: new Set(settings.allow.map(String)),
    agent,
    poke,
  };
  // Every copy of the service has the same one, and nobody has to write it down.
  const password = createHmac("sha256", secret).update(TELEGRAM).digest("hex");

  /** The address has the token in it, and so may an error of `fetch`: neither goes into a log. */
  async function call(method: string, body: object, seconds = 30): Promise<Answer> {
    const isForm = body instanceof FormData;
    try {
      const response = await fetch(`${api}/bot${token}/${method}`, {
        method: "POST",
        headers: isForm ? {} : { "Content-Type": "application/json" },
        body: isForm ? body : JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.any([
          AbortSignal.timeout(seconds * 1000),
          ...(method === "getUpdates" ? [leave.signal] : []),
        ]),
      });
      return (await response.json()) as Answer;
    } catch {
      return { ok: false, description: "no answer" };
    }
  }
  const order = ({ method, ...body }: Order) => call(method, body);
  async function send(post: Post): Promise<Sent> {
    const answer = await write(post);
    if (answer.ok) return "done";
    const { error_code: code = 0, parameters } = answer;
    if (code === 429) return { again: parameters?.retry_after ?? 5 };
    complain(`post ${post.n}`, answer);
    // Blocked, deleted, or something that it will never take.
    return code === 400 || code === 403 ? "failed" : { again: 2 ** Math.min(post.tries, 10) };
  }

  async function write({ owner, kind, text, n }: Post): Promise<Answer> {
    const chat = { chat_id: personOf(owner) };
    // A preview would open the address, before anybody tapped on it.
    const quiet = { ...chat, link_preview_options: { is_disabled: true } };
    if (kind === "file") {
      const form = new FormData();
      form.set("chat_id", String(chat.chat_id));
      form.set("caption", "The answer is long, so here it is as a file.");
      form.set("document", new File([text], "answer.md", { type: "text/markdown" }));
      return call("sendDocument", form, 60);
    }
    if (kind === "ask") {
      // Only what can be read in full can be agreed to.
      const long = isTooLong(text);
      const note = long ? "\n\nThis is too long to show here, so you can only say no." : "";
      const yes = long ? [] : [{ text: "Yes", callback_data: `y:${n}` }];
      const buttons = [[...yes, { text: "No", callback_data: `n:${n}` }]];
      return call("sendMessage", {
        ...quiet,
        text: shortened(text) + note,
        reply_markup: { inline_keyboard: buttons },
      });
    }
    const pretty = await call("sendMessage", { ...quiet, text: toHtml(text), parse_mode: "HTML" });
    // It didn't like our tags. The words matter more.
    return pretty.error_code === 400 ? call("sendMessage", { ...quiet, text }) : pretty;
  }

  /** Tells Telegram where we are, until it has heard it. */
  let isKnown = false;
  async function register() {
    const answer = address
      ? await call("setWebhook", {
          url: address.replace(/\/$/, "") + PATH,
          secret_token: password,
          allowed_updates: NEWS,
        })
      : await call("deleteWebhook", {});
    if (!answer.ok) complain("the start", answer);
    isKnown = answer.ok;
  }

  const round = await openRound(
    TELEGRAM,
    {
      dollars,
      works,
      send,
      async before() {
        if (!isKnown) await register();
      },
      typing: (owner) => void call("sendChatAction", { chat_id: personOf(owner), action: "typing" }),
    },
    getDb,
  );

  /** True when it is written down. One that fails again and again would hold up everybody behind it, so it is left out.
   * While the database is away, nothing is: they all wait at Telegram, for a day. */
  let failed = 0;
  async function heard(update: unknown) {
    try {
      for (const one of await receive(await getDb(), desk, update)) await order(one);
      failed = 0;
      return true;
    } catch (error) {
      console.error(error);
      // A database can also read and not write, for a while.
      const isAway = await round.register().then(
        () => false,
        () => true,
      );
      if (isAway || ++failed < TRIES) return false;
      failed = 0;
      return true;
    }
  }

  /** Asks for news and waits for it. The next question says up to where we have everything. */
  async function listen() {
    for (let offset = 0; !leave.signal.aborted;) {
      const given = isKnown ? await call("getUpdates", { offset, timeout: 25, allowed_updates: NEWS }, 40) : undefined;
      if (given && !given.ok && !leave.signal.aborted) complain("news", given);
      let isFine = !!given?.ok;
      for (const update of isFine ? (given!.result as { update_id: number }[]) : []) {
        if (leave.signal.aborted) return;
        isFine = await heard(update);
        if (!isFine) break;
        offset = update.update_id + 1;
      }
      // Two that ask at the same time throw each other out.
      if (!isFine) await Bun.sleep(given?.error_code === 409 ? 30_000 : 1_000);
    }
  }
  if (works && !address) void listen();

  async function incoming(request: Request): Promise<Response> {
    const given = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
    const right = Buffer.from(password);
    if (request.method !== "POST" || given.length !== right.length || !timingSafeEqual(given, right))
      return new Response(null, { status: 401 });
    const update: unknown = await request.json().catch(() => undefined);
    try {
      const [first, ...more] = await receive(await getDb(), desk, update);
      for (const one of more) void order(one);
      // It does what stands in the answer, which saves us a call.
      return first ? Response.json(first) : new Response(null, { status: 200 });
    } catch (error) {
      console.error(error);
      // It sends the same one again.
      return new Response(null, { status: 503 });
    }
  }

  return {
    answer: incoming,
    look: round.look,
    async stop() {
      leave.abort();
      await round.stop();
    },
  };
}
