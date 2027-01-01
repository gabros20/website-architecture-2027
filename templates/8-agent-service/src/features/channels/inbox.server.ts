import { and, desc, eq, lt, sql } from "drizzle-orm";
import { stepId } from "../../client.ts";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { models } from "../../server/models.server.ts";
import { user } from "../account/tables.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { runs } from "../chat/tables.server.ts";
import { answer, begin, readTask, stop, tell } from "../tasks/store.server.ts";
import { isLast, tasks } from "../tasks/tables.server.ts";
import { channelHeard, channelPosts, channelTasks } from "./tables.server.ts";

/** All people of a channel belong to one caller. It has no key: nobody outside this process can ask in its name. */
export const ownerOf = (channel: string, person: string | number) => `${channel}/${person}`;

export interface Desk {
  /** "telegram" or "slack": what its owners and its caller are called. */
  channel: string;
  /** Which bot of it, so that two don't mix up their messages. */
  bot: string;
  /** What a command begins with. Slack keeps the slash for itself. */
  sign: "/" | "!";
  allow: Set<string>;
  agent: Agent;
  poke: () => void;
  /** What /help says, when it isn't the usual. */
  hello?: string;
}

interface Whole {
  text: string;
  isForeign: boolean;
}

interface Said {
  /** The number that the channel gave this message. */
  id: string;
  person: string;
  /** Which of the person's conversations, where there are several: an issue. */
  place?: string;
  text: string;
  /** The same with everything that somebody who hears it for the first time has to know, for a new conversation. */
  whole?: Whole | undefined;
  /** Somebody else wrote it. */
  isForeign?: boolean;
  /** It came as sound, and this channel can answer that way. */
  isSpoken?: boolean;
}

/** `say` goes back at once. `works`: the answer comes later. Neither: it was here before, or nobody knows the person.
 * `isBusy`: it is not written down. A channel that can bring it again should do that. */
interface Heard {
  say?: string;
  works?: true;
  isBusy?: true;
}

const hello = (sign: string) =>
  `Write what you need. Everything belongs to one conversation until you send ${sign}new. ${sign}stop ends what it does.`;

/**
 * One message. Everything is in the database before the channel hears that it arrived, so what a crash takes away is
 * sent again. The same one again changes nothing, because its number is written down with it.
 */
export async function hear(db: Db, desk: Desk, said: Said): Promise<Heard> {
  const { id: number, person, place = "", text, whole, isForeign = false, isSpoken = false } = said;
  if (!desk.allow.has(person)) return {};
  const [, sign, command, rest = ""] = /^([/!])(\w+)\s*([^]*)$/.exec(text) ?? [];
  const order = sign === desk.sign ? command : undefined;
  const owner = ownerOf(desk.channel, person);
  const isNew = order === "new";
  const id = await idOf(desk, number);
  const done = await once(db, desk.channel, owner, id, async (tx): Promise<Heard | undefined> => {
    if (order === "start" || order === "help") return { say: desk.hello ?? hello(desk.sign) };
    if (!text.trim()) return { say: "I can only read text." };
    if (order === "stop") return (await stopLast(tx, owner, place)) ? {} : { say: "Nothing is running." };
    if (isNew)
      await tx
        .update(channelTasks)
        .set({ over: true })
        .where(and(eq(channelTasks.owner, owner), eq(channelTasks.place, place)));
    if (isNew && !rest) return { say: "Fine, something new. What is it?" };
    const words = isNew ? rest : text;
    const first = (!isNew && whole) || { text: words, isForeign };
    await take(tx, desk, owner, { id, place, text: words, whole: first, isForeign, isSpoken });
    return undefined;
  });
  if (done === "again") return {};
  if (done === "busy") return { say: "It is busy right now. Write that again in a moment.", isBusy: true };
  if (done) return done;
  desk.poke();
  // A helper asks, and whoever sent it waits: these words are heard after the decision.
  const [now] = await last(db, owner, place);
  if (now?.status === "away" && (await readTask(db, owner, now.id)).questions.length)
    return { say: "I have that. The question above still waits for your yes or no." };
  return { works: true };
}

/** What a message is called here. The same message always gets the same name. */
const idOf = ({ channel, bot }: Desk, number: string) => stepId(channel, bot, number);

/** Whether a message is written down already. For a channel that has to fetch more before it can hand it over. */
export async function wasHeard(db: Db, desk: Desk, person: string, number: string) {
  const at = and(eq(channelHeard.owner, ownerOf(desk.channel, person)), eq(channelHeard.id, await idOf(desk, number)));
  return (await db.select({ id: channelHeard.id }).from(channelHeard).where(at)).length > 0;
}

const last = (db: Db, owner: string, place: string) =>
  db
    .select({ id: channelTasks.task, agent: tasks.agent, version: tasks.version, status: runs.status })
    .from(channelTasks)
    .innerJoin(tasks, eq(tasks.id, channelTasks.task))
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .where(and(eq(channelTasks.owner, owner), eq(channelTasks.place, place), eq(channelTasks.over, false)))
    .orderBy(desc(channelTasks.createdAt))
    .limit(1);

async function stopLast(db: Db, owner: string, place: string) {
  const [task] = await last(db, owner, place);
  if (!task || !["working", "waiting", "away"].includes(task.status)) return false;
  await stop(db, owner, task.id);
  return true;
}

/** Telegram keeps what we haven't taken for a day, Slack for some minutes. */
const DAYS = 3;

/** Does something for a person, one thing after the other, and never the same thing twice. */
async function once<T>(
  db: Db,
  channel: string,
  owner: string,
  id: string,
  what: (tx: Tx) => Promise<T>,
): Promise<T | "again" | "busy"> {
  const all = () =>
    db.transaction(async (tx) => {
      await tx.insert(user).values({ id: owner, caller: channel }).onConflictDoNothing();
      // Two messages of one person at the same moment go one after the other.
      await tx.select().from(user).where(eq(user.id, owner)).for("no key update");
      const isFresh = await tx.insert(channelHeard).values({ owner, id }).onConflictDoNothing().returning();
      if (!isFresh.length) return "again" as const;
      const old = lt(channelHeard.createdAt, sql`now() - interval '1 day' * ${DAYS}`);
      await tx.delete(channelHeard).where(and(eq(channelHeard.owner, owner), old));
      return what(tx);
    });
  // By the clock: Slack hangs up after 3 seconds, however slow the database is.
  const until = Date.now() + 1_500;
  for (;;)
    try {
      return await all();
    } catch (error) {
      if (!(error instanceof Expected && error.code === "busy")) throw error;
      // The answer before it is about to end. That takes a second, and longer when its server is gone.
      // Slack hangs up after three.
      if (Date.now() > until) return "busy";
      await Bun.sleep(200);
    }
}

interface Words {
  id: string;
  place: string;
  text: string;
  whole: Whole;
  isForeign: boolean;
  isSpoken: boolean;
}

const writer = (isForeign: boolean) => (isForeign ? ("stranger" as const) : undefined);

/** Words of a person go to the task they talk with, or begin one. */
async function take(tx: Tx, { agent, channel }: Desk, owner: string, words: Words) {
  const { id, place, text, whole, isForeign, isSpoken: spoken } = words;
  const [task] = await last(tx, owner, place);
  // A task keeps the words that its agent had at the beginning. After a change in there, a new one begins.
  const goesOn = task?.agent === agent.name && task.version === agent.version;
  if (goesOn) {
    await tx.update(channelTasks).set({ listening: true, spoken }).where(eq(channelTasks.task, task.id));
    await tell(tx, owner, task.id, { id, text, by: writer(isForeign) });
  } else {
    const model = agent.model ?? models()[0]!.id;
    const wanted = { id, agent: agent.name, text: whole.text, by: writer(whole.isForeign) };
    await begin(tx, { name: channel, owner }, wanted, agent, model);
    await tx.insert(channelTasks).values({ task: id, owner, place, spoken });
  }
}

/** The same for a yes that is written: a message that comes again doesn't decide again. Nothing when it was here before. */
export async function decideOnce(
  db: Db,
  desk: Desk,
  number: string,
  what: { n: number; person: string; yes: boolean },
) {
  if (!desk.allow.has(what.person)) return undefined;
  const id = await idOf(desk, number);
  const owner = ownerOf(desk.channel, what.person);
  const done = await once(db, desk.channel, owner, id, (tx) => decide(tx, { ...desk, poke: () => {} }, what));
  desk.poke();
  return typeof done === "string" ? undefined : done;
}

/** A press on yes or no. Only the person whose task asked can press: the button says which question, never whose. */
export async function decide(
  db: Db,
  { channel, allow, poke }: Desk,
  { n, person, yes }: { n: number; person: string; yes: boolean },
): Promise<{ say: string; /** What stands in the place of the question now. */ text?: string }> {
  const owner = ownerOf(channel, person);
  const [post] =
    allow.has(person) && Number.isSafeInteger(n)
      ? await db
          .select()
          .from(channelPosts)
          .where(and(eq(channelPosts.n, n), eq(channelPosts.owner, owner)))
      : [];
  if (!post?.call) return { say: "This question isn't there any more" };
  try {
    await answer(db, owner, post.task, { call: post.call, yes });
  } catch (error) {
    if (!(error instanceof Expected)) throw error;
    return { say: "That is decided already, or it is too late" };
  }
  poke();
  return { say: yes ? "Yes" : "No", text: `${shortened(post.text)}\n\nYou said ${yes ? "yes" : "no"}.` };
}

const ROOM = 3_800;
/** Too long to be read in full here. Then nobody can say yes to it here either. */
export const isTooLong = (text: string) => text.length > ROOM;
export const shortened = (text: string) => (isTooLong(text) ? `${text.slice(0, ROOM).toWellFormed()}…` : text);
