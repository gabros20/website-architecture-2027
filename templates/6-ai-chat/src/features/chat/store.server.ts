import { and, asc, desc, eq, gt, gte, lt, max, sql } from "drizzle-orm";
import type { ModelMessage } from "ai";
import { storable } from "../../lib/storable.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { asked, type Added } from "./added.ts";
import { closeCalls } from "./calls.ts";
import type { Part, Status } from "./part.ts";
import { toTurns } from "./view.ts";
import { entries, pieces, runs, threads } from "./tables.server.ts";

/** No sign of life for this long means that the server making the answer is gone. */
const SILENT = 30;

/** Adds messages for an answer that is being made. False when it is over: this server was silent for so long that the
 * conversation went on without it. */
export async function appendTo(tx: Tx, run: { id: string; threadId: string }, messages: ModelMessage[]) {
  const [mine] = await tx
    .select({ id: runs.id })
    .from(runs)
    .where(and(eq(runs.id, run.id), eq(runs.status, "working")))
    .for("update");
  if (mine) await append(tx, run.threadId, messages);
  return !!mine;
}

/** Adds messages to the end of a conversation. The only way to write into it. */
async function append(tx: Tx, threadId: string, messages: ModelMessage[]) {
  if (!messages.length) return;
  const [thread] = await tx
    .update(threads)
    .set({ length: sql`${threads.length} + ${messages.length}`, updatedAt: new Date() })
    .where(eq(threads.id, threadId))
    .returning({ length: threads.length });
  const first = thread!.length - messages.length;
  await tx.insert(entries).values(messages.map((message, i) => ({ threadId, seq: first + i, message })));
}

export const readEntries = (db: Db, threadId: string, from = 0) =>
  db
    .select({ seq: entries.seq, message: entries.message })
    .from(entries)
    .where(and(eq(entries.threadId, threadId), gte(entries.seq, from)))
    .orderBy(asc(entries.seq));

export const listThreads = (db: Db, userId: string) =>
  db
    .select({ id: threads.id, title: threads.title, updatedAt: threads.updatedAt })
    .from(threads)
    .where(eq(threads.userId, userId))
    .orderBy(desc(threads.updatedAt))
    .limit(100);

export async function readThread(db: Db, userId: string, id: string) {
  const [thread] = await db
    .select()
    .from(threads)
    .where(and(eq(threads.id, id), eq(threads.userId, userId)));
  return thread;
}

/** The last answer of a conversation, finished or not. One whose server is gone counts as interrupted. */
export async function lastRun(db: Db, userId: string, threadId: string) {
  await endLost(db, threadId);
  const [run] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.threadId, threadId), eq(runs.userId, userId)))
    .orderBy(desc(runs.seq))
    .limit(1);
  return run;
}

/** A whole conversation for its page, or undefined when there is none, or it is somebody else's. */
export async function readTurns(db: Db, userId: string, id: string) {
  const thread = await readThread(db, userId, id);
  if (!thread) return undefined;
  await endLost(db, id);
  const all = await db
    .select({ id: runs.id, seq: runs.seq, status: runs.status })
    .from(runs)
    .where(eq(runs.threadId, id))
    .orderBy(asc(runs.seq));
  return { title: thread.title, model: thread.model, turns: toTurns(await readEntries(db, id), all) };
}

export const deleteThread = (db: Db, userId: string, id: string) =>
  db.delete(threads).where(and(eq(threads.id, id), eq(threads.userId, userId)));

const endLost = (db: Db, threadId: string) =>
  db
    .update(runs)
    .set({ status: "interrupted" })
    .where(
      and(
        eq(runs.threadId, threadId),
        eq(runs.status, "working"),
        lt(runs.beat, sql`now() - interval '1 second' * ${SILENT}`),
      ),
    );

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
}

/** Writes the question down and opens a run for its answer. Says "busy" while another answer is being made. */
export async function ask(db: Db, userId: string, question: Question) {
  const { id, threadId, files, zone, model, instructions } = question;
  const text = storable(question.text);
  await endLost(db, threadId);
  return db.transaction(async (tx) => {
    const title = storable(text.trim().replace(/\s+/g, " ").slice(0, 80));
    await tx.insert(threads).values({ id: threadId, userId, title, model, instructions }).onConflictDoNothing();
    // Locked, so two questions at once wait here for each other.
    const [thread] = await tx
      .select()
      .from(threads)
      .where(and(eq(threads.id, threadId), eq(threads.userId, userId)))
      .for("update");
    if (!thread) return "missing" as const;
    const [known] = await tx
      .select()
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.threadId, threadId)));
    if (known) return { run: known, thread, again: true };
    const [run] = await tx
      .insert(runs)
      .values({ id, threadId, userId, seq: thread.length })
      .onConflictDoNothing()
      .returning();
    if (!run) return "busy" as const;
    const before = await readEntries(tx, threadId, await lastQuestion(tx, threadId, run.seq));
    await append(tx, threadId, [...closeCalls(before.map((e) => e.message)), asked(text, files, zone)]);
    return { run, thread, again: false };
  });
}

async function lastQuestion(tx: Tx, threadId: string, before: number) {
  const where = and(eq(runs.threadId, threadId), lt(runs.seq, before));
  const [row] = await tx
    .select({ seq: max(runs.seq) })
    .from(runs)
    .where(where);
  return row?.seq ?? 0;
}

/** Asks whoever makes the answer to stop. */
export const stop = (db: Db, userId: string, id: string) =>
  db
    .update(runs)
    .set({ stop: true })
    .where(and(eq(runs.id, id), eq(runs.userId, userId), eq(runs.status, "working")));

/** Saves the next piece, gives a sign of life, and says whether to go on. */
export async function savePiece(db: Db, runId: string, seq: number, parts: Part[]) {
  const [run] = await db
    .update(runs)
    .set({ beat: sql`now()` })
    .where(and(eq(runs.id, runId), eq(runs.status, "working")))
    .returning({ stop: runs.stop });
  // The same number again is the same piece with more in it: we never heard that the first try arrived.
  if (parts.length)
    await db
      .insert(pieces)
      .values({ runId, seq, parts })
      .onConflictDoUpdate({ target: [pieces.runId, pieces.seq], set: { parts } });
  return run ? !run.stop : false;
}

export const endRun = (db: Db, id: string, status: Status) =>
  db
    .update(runs)
    .set({ status })
    .where(and(eq(runs.id, id), eq(runs.status, "working")));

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
  if (run.status === "working") await endLost(db, run.threadId);
  const rows = await db
    .select({ seq: pieces.seq, parts: pieces.parts })
    .from(pieces)
    .where(and(eq(pieces.runId, id), gt(pieces.seq, after)))
    .orderBy(asc(pieces.seq));
  return { status: run.status, rows };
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
        yield part;
        if (part.type === "end") return;
      }
    }
    // The server that made it is gone, so nobody wrote an end.
    if (now.status !== "working") {
      yield { type: "end", status: now.status };
      return;
    }
    await new Promise((done) => setTimeout(done, 300));
  }
}
