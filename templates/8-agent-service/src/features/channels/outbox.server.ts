import { and, asc, eq, gt, inArray, like, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db, Tx } from "../../server/db.server.ts";
import type { Status } from "../chat/part.ts";
import { readEntries } from "../chat/store.server.ts";
import { runs } from "../chat/tables.server.ts";
import { lastWords } from "../chat/view.ts";
import { readTask } from "../tasks/store.server.ts";
import type { Question } from "../tasks/task.ts";
import { split } from "./format.ts";
import { channelPosts, channelTasks } from "./tables.server.ts";

type Post = typeof channelPosts.$inferInsert;
export type Sent = "done" | "failed" | { again: number };

/** What a channel can show. `letters` in one message, and an answer of more `parts` than this is a file instead. */
export interface Fits {
  letters: number;
  parts: number;
}
/** For a chat. Telegram takes 4,096 letters. The signs of the markdown count here, and a link gets a few more letters. */
const CHAT: Fits = { letters: 3_500, parts: 4 };
/** So many conversations are looked at in one round. */
const MANY = 200;
/** Letters that somebody would still listen to: about two minutes. */
const LOUD = 1_500;
/** After so many hours a post is given up. Until then it is tried less and less often. */
const HOURS = 24;
/** Seconds between two tries, at most. */
const SELDOM = 600;
/** Whoever sends a post has it for so many seconds. */
const HOLD = 60;

const rests = (status: Status) => status !== "working" && status !== "waiting" && status !== "away";

/** Why an answer ended early, for the person. `over` when this conversation can't go on. */
function endOf(status: Status, why: string | null): { say: string; over?: true } {
  if (status === "limit" && why?.startsWith("task:"))
    return { say: "The money for this conversation is used up. Your next message starts a new one.", over: true };
  if (why === "too long")
    return { say: "This conversation got too long. Your next message starts a new one.", over: true };
  if (status === "limit") return { say: "The money for now is used up. Try again tomorrow." };
  if (status === "modelDown") return { say: "The model doesn't answer. Write again in a moment." };
  if (status === "refused") return { say: "The model won't answer this." };
  if (status === "interrupted") return { say: "It broke off here. Write if it should go on." };
  if (status === "stopped") return { say: "Stopped." };
  return { say: "" };
}

const cardOf = ({ tool, fields }: Question) =>
  [`May it do this? ${tool}`, ...fields.map(([name, value]) => `${name}: ${value}`)].join("\n\n");

/** Puts new answers and questions of a channel among the posts, and gives the people for whom something is at work. */
export async function collect(db: Db, channel: string, fits = CHAT): Promise<string[]> {
  const all = await db
    .select({ task: channelTasks.task })
    .from(channelTasks)
    .where(and(eq(channelTasks.listening, true), like(channelTasks.owner, `${channel}/%`)))
    .orderBy(asc(channelTasks.lookedAt))
    .limit(MANY);
  if (all.length === MANY) {
    const these = all.map(({ task }) => task);
    await db
      .update(channelTasks)
      .set({ lookedAt: sql`now()` })
      .where(inArray(channelTasks.task, these));
  }
  const working: string[] = [];
  for (const { task } of all)
    try {
      const owner = await db.transaction((tx) => collectFrom(tx, task, fits));
      if (owner) working.push(owner);
    } catch (error) {
      // The others don't wait for this one.
      console.error(`Posts of task ${task}:`, error);
    }
  return working;
}

async function collectFrom(tx: Tx, id: string, fits: Fits): Promise<string | undefined> {
  // A message that comes in now waits until this is done, and is heard with the next look.
  const [task] = await tx
    .select()
    .from(channelTasks)
    .where(and(eq(channelTasks.task, id), channelTasks.listening))
    .for("update", { skipLocked: true });
  if (!task) return undefined;
  const { owner, place, spoken } = task;
  const fresh = await tx
    .select()
    .from(runs)
    .where(and(eq(runs.threadId, id), gt(runs.seq, task.seen)))
    .orderBy(asc(runs.seq));
  const put = async (posts: Post[]) => {
    if (posts.length) await tx.insert(channelPosts).values(posts).onConflictDoNothing();
  };
  for (const [i, run] of fresh.entries()) {
    const next = fresh[i + 1];
    if (!rests(run.status)) {
      if (run.status === "working") return owner;
      const { questions } = await readTask(tx, owner, id);
      const asks = questions.map((q) => ({ call: q.call, task: q.task, text: cardOf(q) }));
      await put(asks.map((ask) => ({ ...ask, owner, place, run: run.id, kind: "ask" as const })));
      return questions.length ? undefined : owner;
    }
    const { say, over } = endOf(run.status, run.why);
    // Whoever writes something else instead of a yes knows that this ended.
    if (run.status !== "stopped" || !next) {
      const said = (await readEntries(tx, id, run.seq)).filter(({ seq }) => !next || seq < next.seq);
      const text = [lastWords(said), say].filter(Boolean).join("\n\n") || "It is done, and has nothing to say.";
      const parts = split(text, fits.letters);
      const kind = parts.length > fits.parts ? "file" : "text";
      const texts = kind === "file" ? [text] : parts;
      const post = { owner, place, run: run.id, task: id };
      await put(texts.map((one, part) => ({ ...post, part, kind, text: one })));
      if (spoken && text.length <= LOUD) await put([{ ...post, part: texts.length, kind: "voice", text }]);
    }
    await tx
      .update(channelTasks)
      .set({ seen: run.seq, listening: !!next, ...(over && { over }) })
      .where(eq(channelTasks.task, id));
  }
  return undefined;
}

/**
 * Sends what waits, one message for each conversation and call of this: Telegram takes about one in a second. A post is held
 * first and sent then. When a server dies between the two, it goes out a minute later. When it dies after sending and
 * before writing that down, it goes out twice: no chat service offers a way around that.
 */
export async function deliver(
  db: Db,
  channel: string,
  send: (post: typeof channelPosts.$inferSelect) => Promise<Sent>,
) {
  const before = alias(channelPosts, "before");
  const first = db
    .select({ n: sql`min(${before.n})` })
    .from(before)
    .where(and(eq(before.owner, channelPosts.owner), eq(before.place, channelPosts.place), eq(before.state, "todo")));
  const free = db
    .select({ n: channelPosts.n })
    .from(channelPosts)
    .where(
      and(
        eq(channelPosts.state, "todo"),
        lte(channelPosts.after, sql`now()`),
        like(channelPosts.owner, `${channel}/%`),
        eq(channelPosts.n, first),
      ),
    )
    .limit(20)
    .for("update", { skipLocked: true });
  const held = await db
    .update(channelPosts)
    .set({ after: sql`now() + interval '1 second' * ${HOLD}`, tries: sql`${channelPosts.tries} + 1` })
    .where(inArray(channelPosts.n, free))
    .returning();
  await Promise.all(
    held.map(async (post) => {
      const sent = await send(post);
      const isOld = Date.now() - post.createdAt.getTime() > HOURS * 3_600_000;
      const isLost = sent === "failed" || (sent !== "done" && isOld);
      if (isLost) console.error(`Post ${post.n} didn't arrive`);
      const change =
        typeof sent === "object" && !isLost
          ? { after: sql`now() + interval '1 second' * ${Math.min(sent.again, SELDOM)}` }
          : { state: isLost ? ("failed" as const) : ("done" as const) };
      // Somebody else has it when this took too long. That it arrived is true all the same. That it didn't is theirs to say.
      const isOurs = and(eq(channelPosts.tries, post.tries), eq(channelPosts.state, "todo"));
      await db
        .update(channelPosts)
        .set(change)
        .where(and(eq(channelPosts.n, post.n), sent === "done" ? undefined : isOurs));
    }),
  );
  return held.length;
}
