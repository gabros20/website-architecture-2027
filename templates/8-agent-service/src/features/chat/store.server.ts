import { and, asc, desc, eq, gt, gte, isNull, lt, sql } from "drizzle-orm";
import type { ModelMessage } from "ai";
import { storable } from "../../lib/storable.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { asked, type Added } from "./added.ts";
import { closeCalls } from "./calls.ts";
import type { By, Part } from "./part.ts";
import { giveUp, readOperations, takeWords } from "../runs/store.server.ts";
import { textOf, toTurns } from "./view.ts";
import { entries, pieces, runs, threads } from "./tables.server.ts";

/** Adds messages to the end of a conversation. The only way to write into it. */
export async function append(tx: Tx, threadId: string, messages: ModelMessage[], by?: By) {
  if (!messages.length) return;
  const [thread] = await tx
    .update(threads)
    .set({ length: sql`${threads.length} + ${messages.length}`, updatedAt: new Date() })
    .where(eq(threads.id, threadId))
    .returning({ length: threads.length });
  const first = thread!.length - messages.length;
  await tx.insert(entries).values(messages.map((message, i) => ({ threadId, seq: first + i, message, by })));
}

export const readEntries = (db: Db, threadId: string, from = 0) =>
  db
    .select({ seq: entries.seq, message: entries.message })
    .from(entries)
    .where(and(eq(entries.threadId, threadId), gte(entries.seq, from)))
    .orderBy(asc(entries.seq));

/** What the person wrote in a conversation. Not the files that came with it, and nothing that a model or somebody else
 * wrote: a poisoned page could put an address in there. What the person wrote where a task comes from does count. */
export async function wordsOf(db: Db, threadId: string): Promise<string> {
  const [thread] = await db.select({ from: threads.from }).from(threads).where(eq(threads.id, threadId));
  const all = await db
    .select({ message: entries.message })
    .from(entries)
    .where(and(eq(entries.threadId, threadId), isNull(entries.by)))
    .orderBy(asc(entries.seq));
  const own = all.flatMap(({ message }) => (message.role === "user" ? [textOf(message)] : []));
  const { from } = thread!;
  return (from ? [await wordsOf(db, from), ...own] : own).join("\n");
}

export const listThreads = (db: Db, userId: string) =>
  db
    .select({ id: threads.id, title: threads.title, updatedAt: threads.updatedAt })
    .from(threads)
    .where(and(eq(threads.userId, userId), isNull(threads.helper)))
    .orderBy(desc(threads.updatedAt))
    .limit(100);

export async function readThread(db: Db, userId: string, id: string) {
  const [thread] = await db
    .select()
    .from(threads)
    .where(and(eq(threads.id, id), eq(threads.userId, userId)));
  return thread;
}

/** A whole conversation for its page, or undefined when there is none, or it is somebody else's. */
export async function readTurns(db: Db, userId: string, id: string) {
  const thread = await readThread(db, userId, id);
  if (!thread) return undefined;
  const all = await db
    .select({ id: runs.id, seq: runs.seq, status: runs.status })
    .from(runs)
    .where(eq(runs.threadId, id))
    .orderBy(asc(runs.seq));
  return {
    title: thread.title,
    model: thread.model,
    turns: toTurns(
      await readEntries(db, id),
      all,
      await readOperations(
        db,
        all.map((run) => run.id),
      ),
    ),
  };
}

export async function deleteThread(db: Db, userId: string, id: string) {
  const mine = and(eq(threads.id, id), eq(threads.userId, userId));
  return (await db.delete(threads).where(mine).returning({ id: threads.id })).length > 0;
}

export interface Question {
  /** Made by the browser. Sending the same question twice, after a lost connection, starts one answer. */
  id: string;
  threadId: string;
  text: string;
  /** Files that came with it. */
  files?: Added[];
  /** For a new conversation. */
  model: string;
  instructions: string;
  /** The time zone of the person. With it the question says when it was asked. */
  zone?: string | undefined;
  /** Who wrote the text, when it wasn't the person. After words of strangers the conversation is careful. */
  by?: By | undefined;
  /** Another app asks for the person. What it writes could come from anywhere, and the answer goes back to it. */
  fromApp?: boolean;
}

/** Writes the question down and opens a run for its answer. Says "busy" while another answer is being made. */
export async function ask(db: Db, userId: string, question: Question) {
  const { id, threadId, files, zone, model, instructions, fromApp, by = fromApp ? "stranger" : undefined } = question;
  const text = storable(question.text);
  return db.transaction(async (tx) => {
    const title = storable(text.trim().replace(/\s+/g, " ").slice(0, 80));
    await tx.insert(threads).values({ id: threadId, userId, title, model, instructions }).onConflictDoNothing();
    // Locked, so two questions at once wait here for each other. Not "for update": the end of a run only looks whether its
    // conversation is there, would wait for that, and we wait below for the end of the run.
    const [thread] = await tx
      .select()
      .from(threads)
      .where(and(eq(threads.id, threadId), eq(threads.userId, userId)))
      .for("no key update");
    if (!thread) return "missing" as const;
    const [known] = await tx
      .select()
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.threadId, threadId)));
    if (known) return { run: known, thread, again: true };
    // An app can't say no for the person either.
    if (fromApp && (await waits(tx, threadId))) return "busy" as const;
    if (by === "stranger") await tx.update(threads).set({ strangers: true }).where(eq(threads.id, threadId));
    // Whoever writes something else instead of a yes or no has decided too. Helpers go on.
    await giveUp(tx, threadId, ["waiting"]);
    const [run] = await tx
      .insert(runs)
      .values({ id, threadId, userId, seq: thread.length })
      .onConflictDoNothing()
      .returning();
    if (!run) return "busy" as const;
    const last = await lastRun(tx, threadId, run.seq);
    const before = last ? await readEntries(tx, threadId, last.seq) : [];
    const operations = last ? await readOperations(tx, [last.id]) : [];
    const closed = closeCalls(
      before.map((e) => e.message),
      operations,
    );
    await append(tx, threadId, closed);
    // Words that came while the last answer ended early: nobody has answered them yet.
    const words = last ? await takeWords(tx, { id: last.id, threadId }) : [];
    const seq = run.seq + closed.length + words.length;
    if (seq > run.seq) await tx.update(runs).set({ seq }).where(eq(runs.id, id));
    await append(tx, threadId, [asked(text, files, zone)], by);
    return { run: { ...run, seq }, thread, again: false };
  });
}

const waits = async (tx: Tx, threadId: string) =>
  (
    await tx
      .select({ id: runs.id })
      .from(runs)
      .where(and(eq(runs.threadId, threadId), eq(runs.status, "waiting")))
  ).length > 0;

async function lastRun(tx: Tx, threadId: string, before: number) {
  const [run] = await tx
    .select({ id: runs.id, seq: runs.seq })
    .from(runs)
    .where(and(eq(runs.threadId, threadId), lt(runs.seq, before)))
    .orderBy(desc(runs.seq))
    .limit(1);
  return run;
}

/** Whether this person has an answer with this id. */
export const hasAnswer = async (db: Db, userId: string, id: string) =>
  (await db.$count(runs, and(eq(runs.id, id), eq(runs.userId, userId)))) > 0;

/** Pieces after a number, and how the answer stands. Undefined when it isn't this person's. */
export async function readPieces(db: Db, userId: string, id: string, after: number) {
  // The state first. The other way round, a last piece saved in between would be lost.
  const [run] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.id, id), eq(runs.userId, userId)));
  if (!run) return undefined;
  const rows = await db
    .select({ seq: pieces.seq, parts: pieces.parts })
    .from(pieces)
    .where(and(eq(pieces.runId, id), gt(pieces.seq, after)))
    .orderBy(asc(pieces.seq));
  return { status: run.status, threadId: run.threadId, rows };
}

/** The pieces of an answer from the beginning, then the new ones as they come, until it ends. */
export async function* follow(db: Db, userId: string, id: string): AsyncGenerator<Part> {
  let seen = 0;
  for (;;) {
    const now = await readPieces(db, userId, id, seen);
    if (!now) return;
    for (const { seq, parts } of now.rows) {
      seen = seq;
      for (const part of parts) {
        // Its helpers are at work. It goes on by itself, so whoever listens stays.
        if (part.type === "end" && part.status === "away") continue;
        yield part;
        if (part.type === "end") return;
      }
    }
    // The server that made it is gone, so nobody wrote an end.
    if (now.status !== "working" && now.status !== "away") {
      yield { type: "end", status: now.status };
      return;
    }
    await new Promise((done) => setTimeout(done, now.status === "away" ? 1_000 : 300));
  }
}
