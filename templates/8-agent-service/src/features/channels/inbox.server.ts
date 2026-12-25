import { and, desc, eq, lt, sql } from "drizzle-orm";
import { stepId } from "../../client.ts";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { models } from "../../server/models.server.ts";
import { user } from "../account/tables.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { answer, begin, readTask, stop, tell } from "../tasks/store.server.ts";
import { isLast, tasks } from "../tasks/tables.server.ts";
import { channelHeard, channelPosts, channelTasks } from "./tables.server.ts";

/** The caller that all people in Telegram belong to. It has no key: nobody outside this process can ask in its name. */
export const TELEGRAM = "telegram";
export const ownerOf = (person: number) => `${TELEGRAM}/${person}`;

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
type Message = NonNullable<z.output<typeof Update>["message"]>;
type Press = NonNullable<z.output<typeof Update>["callback_query"]>;

interface Desk {
  /** Its number, so that two bots don't mix up their messages. */
  bot: string;
  allow: Set<number>;
  agent: Agent;
  poke: () => void;
}

const HELLO =
  "Write what you need. Everything belongs to one conversation until you send /new. /stop ends what it does.";

/**
 * One message, or one press on a button. Everything is in the database before Telegram hears that it arrived, so what
 * a crash takes away is sent again. The same one again changes nothing, because its number is written down with it.
 */
export async function receive(db: Db, desk: Desk, given: unknown): Promise<Order[]> {
  const { success, data } = Update.safeParse(given);
  if (!success) return [];
  const { message, callback_query: press } = data;
  if (press) return decide(db, desk, press);
  // Only what one person says to the bot alone. In a group everybody would read the answers.
  if (!message?.from || message.chat.type !== "private") return [];
  const { text = "", chat, from } = message;
  const say = (words: string): Order[] => [{ method: "sendMessage", chat_id: chat.id, text: words }];
  const [, command, rest = ""] = /^\/(\w+)\s*([^]*)$/.exec(text) ?? [];
  if (!desk.allow.has(from.id))
    return command === "start"
      ? say(`This bot doesn't know you. Your number is ${from.id}. Whoever runs it can add it to TELEGRAM_ALLOW.`)
      : [];
  if (command === "start" || command === "help") return say(HELLO);
  if (!text.trim()) return say("I can only read text.");
  const owner = ownerOf(from.id);
  const isNew = command === "new";
  const id = await stepId(TELEGRAM, desk.bot, String(data.update_id));
  const done = await once(db, owner, id, async (tx) => {
    if (command === "stop") return (await stopLast(tx, owner)) ? [] : say("Nothing is running.");
    if (isNew) await tx.update(channelTasks).set({ over: true }).where(eq(channelTasks.owner, owner));
    if (isNew && !rest) return say("Fine, something new. What is it?");
    await take(tx, desk.agent, owner, { id, text: isNew ? rest : text, isForeign: isForeign(message) });
    return undefined;
  });
  if (done === "again") return [];
  if (done === "busy") return say("It is still stopping. Write that again in a moment.");
  if (done) return done;
  desk.poke();
  // A helper asks, and whoever sent it waits: these words are heard after the decision.
  const [now] = await last(db, owner);
  if (now?.status === "away" && (await readTask(db, owner, now.id)).questions.length)
    return say("I have that. The question above still waits for your yes or no.");
  return [{ method: "sendChatAction", chat_id: chat.id, action: "typing" }];
}

const isForeign = (message: Message) => message.forward_origin !== undefined || message.via_bot !== undefined;

const last = (db: Db, owner: string) =>
  db
    .select({ id: channelTasks.task, agent: tasks.agent, version: tasks.version, status: runs.status })
    .from(channelTasks)
    .innerJoin(tasks, eq(tasks.id, channelTasks.task))
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .where(and(eq(channelTasks.owner, owner), eq(channelTasks.over, false)))
    .orderBy(desc(channelTasks.createdAt))
    .limit(1);

async function stopLast(db: Db, owner: string) {
  const [task] = await last(db, owner);
  if (!task || !["working", "waiting", "away"].includes(task.status)) return false;
  await stop(db, owner, task.id);
  return true;
}

/** Telegram keeps what we haven't taken for a day. */
const DAYS = 3;

/** Does something for a person, one thing after the other, and never the same thing twice. */
async function once<T>(db: Db, owner: string, id: string, what: (tx: Db) => Promise<T>): Promise<T | "again" | "busy"> {
  const all = () =>
    db.transaction(async (tx) => {
      await tx.insert(user).values({ id: owner, caller: TELEGRAM }).onConflictDoNothing();
      // Two messages of one person at the same moment go one after the other.
      await tx.select().from(user).where(eq(user.id, owner)).for("no key update");
      const isFresh = await tx.insert(channelHeard).values({ owner, id }).onConflictDoNothing().returning();
      if (!isFresh.length) return "again" as const;
      const old = lt(channelHeard.createdAt, sql`now() - interval '1 day' * ${DAYS}`);
      await tx.delete(channelHeard).where(and(eq(channelHeard.owner, owner), old));
      return what(tx);
    });
  for (let tries = 1; ; tries++)
    try {
      return await all();
    } catch (error) {
      if (!(error instanceof Expected && error.code === "busy")) throw error;
      // The answer before it is about to end. That takes a second, and longer when its server is gone.
      if (tries > 20) return "busy";
      await Bun.sleep(200);
    }
}

interface Words {
  id: string;
  text: string;
  isForeign: boolean;
}

/** Words of a person go to the task they talk with, or begin one. */
async function take(tx: Db, agent: Agent, owner: string, { id, text, isForeign: foreign }: Words) {
  const [task] = await last(tx, owner);
  // A task keeps the words that its agent had at the beginning. After a change in there, a new one begins.
  const goesOn = task?.agent === agent.name && task.version === agent.version;
  if (goesOn) {
    await tx.update(channelTasks).set({ listening: true }).where(eq(channelTasks.task, task.id));
    await tell(tx, owner, task.id, { id, text });
  } else {
    const model = agent.model ?? models()[0]!.id;
    await begin(tx, { name: TELEGRAM, owner }, { id, agent: agent.name, text }, agent, model);
    await tx.insert(channelTasks).values({ task: id, owner });
  }
  if (foreign)
    await tx
      .update(threads)
      .set({ strangers: true })
      .where(eq(threads.id, goesOn ? task.id : id));
}

/** A press on yes or no. Only the person whose task asked can press: the button says which question, never whose. */
async function decide(db: Db, { poke, allow }: Desk, { id, from, data = "", message }: Press): Promise<Order[]> {
  const say = (text: string): Order => ({ method: "answerCallbackQuery", callback_query_id: id, text });
  const [, sign, n] = /^([yn]):(\d{1,15})$/.exec(data) ?? [];
  const owner = ownerOf(from.id);
  const [post] =
    n && allow.has(from.id)
      ? await db
          .select()
          .from(channelPosts)
          .where(and(eq(channelPosts.n, Number(n)), eq(channelPosts.owner, owner)))
      : [];
  if (!post?.call) return [say("This question isn't there any more")];
  const yes = sign === "y";
  try {
    await answer(db, owner, post.task, { call: post.call, yes });
  } catch (error) {
    if (!(error instanceof Expected)) throw error;
    return [say("That is decided already, or it is too late")];
  }
  poke();
  const text = `${shortened(post.text)}\n\nYou said ${yes ? "yes" : "no"}.`;
  const edit = { method: "editMessageText", chat_id: from.id, message_id: message?.message_id, text };
  return [say(yes ? "Yes" : "No"), ...(message ? [edit] : [])];
}

const ROOM = 3_800;
/** Too long to be read in full here. Then nobody can say yes to it here either. */
export const isTooLong = (text: string) => text.length > ROOM;
export const shortened = (text: string) => (isTooLong(text) ? `${text.slice(0, ROOM).toWellFormed()}…` : text);
