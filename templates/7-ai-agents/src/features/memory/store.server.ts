import type { ModelMessage } from "ai";
import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { deleteThread, readEntries, wordsOf } from "../chat/store.server.ts";
import { entries, notes, threads } from "../chat/tables.server.ts";
import { operations } from "../runs/tables.server.ts";
import { memories, type MemoryState } from "./tables.server.ts";

const MOST = 500;
/** So much of it goes into a conversation by itself, the newest first. `recall` finds the rest. */
const ROOM = 6_000;

const mine = (userId: string, id: string) => and(eq(memories.userId, userId), eq(memories.id, id));

export const listMemories = (db: Db, userId: string) =>
  db
    .select({
      id: memories.id,
      text: memories.text,
      quote: memories.quote,
      state: memories.state,
      threadId: memories.threadId,
      createdAt: memories.createdAt,
    })
    .from(memories)
    .where(eq(memories.userId, userId))
    .orderBy(desc(memories.createdAt), memories.id);

const isFull = async (tx: Db, userId: string) =>
  (await tx.select({ n: count() }).from(memories).where(eq(memories.userId, userId)))[0]!.n >= MOST;

/** Something the person writes down, or corrects: then the old one is forgotten. */
export const write = (db: Db, userId: string, text: string, instead?: string) =>
  db.transaction(async (tx) => {
    if (instead) await erase(tx, userId, instead);
    if (await isFull(tx, userId)) throw new Expected("memoryFull");
    await tx.insert(memories).values({ userId, text, state: "active" });
  });

export const accept = (db: Db, userId: string, id: string) =>
  db.transaction(async (tx) => {
    const [row] = await tx.update(memories).set({ state: "active" }).where(mine(userId, id)).returning();
    if (row?.instead) await erase(tx, userId, row.instead);
  });

export const forget = (db: Db, userId: string, id: string) => db.transaction((tx) => erase(tx, userId, id));

/** Deletes a conversation with what was learned in it, also out of the others that heard it. */
export const deleteConversation = (db: Db, userId: string, threadId: string) =>
  db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: memories.id })
      .from(memories)
      .where(and(eq(memories.userId, userId), eq(memories.threadId, threadId)));
    for (const { id } of rows) await erase(tx, userId, id);
    await deleteThread(tx, userId, threadId);
  });

interface Learned {
  userId: string;
  threadId: string;
  /** The same for the same call, so a second run after a crash changes nothing. */
  call: string;
  text: string;
  quote?: string | undefined;
  instead?: string | undefined;
}

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * What the assistant learned. It counts at once only when the person really wrote the quoted words here, and nothing
 * from strangers was read before: a web page could otherwise decide what the assistant believes from now on. Anything
 * else waits as a suggestion.
 */
export const learn = (db: Db, { userId, threadId, call, text, quote, instead }: Learned) =>
  db.transaction(async (tx): Promise<{ memory: string; state: MemoryState }> => {
    const [before] = await tx
      .select({ memory: memories.id, state: memories.state })
      .from(memories)
      .where(and(eq(memories.userId, userId), eq(memories.call, call)));
    if (before) return before;
    if (await isFull(tx, userId)) throw new Refused("The memory is full. Ask the person to delete something there.");
    const [thread] = await tx.select({ strangers: threads.strangers }).from(threads).where(eq(threads.id, threadId));
    const real = !!quote && plain(quote).length > 2 && plain(await wordsOf(tx, threadId)).includes(plain(quote));
    const state = real && !thread!.strangers ? "active" : "suggested";
    const [row] = await tx
      .insert(memories)
      .values({ userId, threadId, call, text, quote: real ? quote : null, state, instead })
      .returning({ memory: memories.id });
    if (instead && state === "active") await erase(tx, userId, instead);
    return { ...row!, state };
  });

const shown = { memory: memories.id, text: memories.text, since: sql<string>`${memories.createdAt}::date::text` };
const active = (userId: string) => and(eq(memories.userId, userId), eq(memories.state, "active"));

/** Memories with one of these words. */
export function seek(db: Db, userId: string, words: string) {
  const wanted = words.split(/\s+/).filter(Boolean).slice(0, 10);
  const like = wanted.map((word) => ilike(memories.text, `%${word.replace(/[\\%_]/g, String.raw`\$&`)}%`));
  return db
    .select(shown)
    .from(memories)
    .where(and(active(userId), or(...like)))
    .orderBy(desc(memories.createdAt))
    .limit(30);
}

/** What the assistant knows about the person, and what this conversation has not heard yet. Undefined when there is
 * nothing new. After notes took the place of its beginning, it hears everything again. */
export async function remind(tx: Db, run: { userId: string; threadId: string }) {
  const all = await tx.select(shown).from(memories).where(active(run.userId)).orderBy(desc(memories.createdAt));
  let room = ROOM;
  const near = all.filter(({ text }) => (room -= text.length) >= 0);
  const [thread] = await tx.select({ notes: threads.notes }).from(threads).where(eq(threads.id, run.threadId));
  const heard = JSON.stringify(await readEntries(tx, run.threadId, thread!.notes ?? 0));
  const fresh = near.filter(({ memory }) => !heard.includes(memory));
  const more = all.length - near.length;
  if (!fresh.length) return undefined;
  return { tool: "recall", result: JSON.stringify({ memories: fresh, ...(more && { more }) }) };
}

/**
 * Deletes a memory, and takes it out of every conversation that was given it. This is the one place that changes what a
 * conversation holds, so thinking from before stays out of it from now on. Notes on a long conversation lose the lines
 * that repeat it. What the person and the assistant wrote in their own words stays where it is.
 */
async function erase(tx: Db, userId: string, id: string) {
  const [gone] = await tx.delete(memories).where(mine(userId, id)).returning();
  if (!gone) return;
  const having = await tx
    .select({ threadId: entries.threadId })
    .from(entries)
    .innerJoin(threads, eq(threads.id, entries.threadId))
    .where(and(eq(threads.userId, userId), sql`${entries.message}::text like ${`%${id}%`}`));
  for (const threadId of new Set(having.map((row) => row.threadId))) {
    const calls = new Set<string>();
    for (const { seq, message } of (await readEntries(tx, threadId)).toReversed()) {
      const now = without(message, id, calls);
      if (now !== message)
        await tx
          .update(entries)
          .set({ message: now })
          .where(and(eq(entries.threadId, threadId), eq(entries.seq, seq)));
    }
    await tx
      .update(operations)
      .set({ input: FORGOTTEN, result: JSON.stringify(FORGOTTEN) })
      .where(inArray(operations.callId, [...calls]));
    for (const { seq, text } of await tx.select().from(notes).where(eq(notes.threadId, threadId))) {
      const less = text.split("\n").filter((line) => !plain(line).includes(plain(gone.text)));
      await tx
        .update(notes)
        .set({ text: less.join("\n") })
        .where(and(eq(notes.threadId, threadId), eq(notes.seq, seq)));
    }
    await tx
      .update(threads)
      .set({ clean: sql`${threads.length}` })
      .where(eq(threads.id, threadId));
  }
}

const FORGOTTEN = { memory: "The person deleted this." };

/** Results come after their calls, so this reads a conversation from its end. */
function without(message: ModelMessage, id: string, calls: Set<string>): ModelMessage {
  if (message.role === "tool") {
    if (!JSON.stringify(message).includes(id)) return message;
    const content = message.content.map((part) => {
      if (part.type !== "tool-result" || !JSON.stringify(part).includes(id)) return part;
      calls.add(part.toolCallId);
      return {
        ...part,
        output: { type: "text" as const, value: lessOf("value" in part.output ? part.output.value : "", id) },
      };
    });
    return { role: "tool", content };
  }
  if (message.role !== "assistant" || typeof message.content === "string") return message;
  let changed = false;
  const content = message.content.map((part) => {
    if (part.type !== "tool-call") return part;
    const { instead, ...rest } = part.input as { instead?: string };
    // It made room for this one, which stays.
    if (instead === id && !calls.has(part.toolCallId)) return ((changed = true), { ...part, input: rest });
    if (!calls.has(part.toolCallId) && !JSON.stringify(part.input).includes(id)) return part;
    calls.add(part.toolCallId);
    changed = true;
    return { ...part, input: FORGOTTEN };
  });
  return changed ? { ...message, content } : message;
}

/** A list of memories loses this one and keeps the rest. */
function lessOf(value: unknown, id: string) {
  try {
    const { memories: list, ...rest } = JSON.parse(String(value)) as { memories?: { memory: string }[] };
    if (list) return JSON.stringify({ memories: list.filter(({ memory }) => memory !== id), ...rest });
  } catch {
    // Not one of our lists. Then all of it goes.
  }
  return JSON.stringify(FORGOTTEN);
}
