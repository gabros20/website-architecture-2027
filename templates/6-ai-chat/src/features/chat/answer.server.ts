import type { Db } from "../../server/db.server.ts";
import type { Limit } from "../usage/store.server.ts";
import type { Traced } from "../usage/trace.server.ts";
import { bill, holdFor } from "./bill.server.ts";
import { callModel } from "./call.server.ts";
import { openCalls, resultOf } from "./calls.ts";
import type { Model } from "./model.ts";
import { isFull, startFromNotes, writeNotes } from "./notes.server.ts";
import { addPart, type Part, type Status } from "./part.ts";
import { readSent, renew, shown } from "./sent.server.ts";
import { sourcesIn } from "./sources.ts";
import { appendTo, endRun, readEntries, savePiece } from "./store.server.ts";
import { use, type Tool } from "./tool.server.ts";
import { rest, waitBefore } from "./trouble.ts";
import { toTurns } from "./view.ts";

/** How often the model may be called for one answer. The last time it has to answer with what it has. */
const STEPS = 8;
/** So often it asks again when the provider is busy. That is about a quarter of a minute: somebody sits there and waits. */
const TRIES = 3;
/** Pieces are saved this often. The page gets every word at once. */
const EVERY = 350;
/** After so many saves in a row that failed, nobody will ever read this answer. */
const MISSES = 10;

export interface Work {
  db: Db;
  run: { id: string; threadId: string; userId: string; seq: number };
  model: Model;
  tools?: Record<string, Tool>;
  limits: Limit[];
  /** Hears every part at once. */
  onPart?: (part: Part) => void;
  /** Hears when a tool is done, and how long it took. */
  onTool?: (tool: Traced["tools"][number]) => void;
}

/**
 * Makes one answer. Each step is one call of the model, or the tools it asked for, and is written down before the next
 * one starts. Nobody has to listen: closing the page does not stop it, `stop()` does.
 */
export async function answer(work: Work): Promise<Status> {
  const { db, run, onPart } = work;
  const stopped = new AbortController();
  let [waiting, seq]: [Part[], number] = [[], 0];

  // One save at a time, in order. What one couldn't save, the next one does: a database that is away for a second is no
  // reason to end an answer.
  let saving = Promise.resolve();
  let misses = 0;
  async function saveAfter(last: Promise<void>) {
    await last;
    const parts = waiting;
    waiting = [];
    try {
      if (!(await savePiece(db, run.id, seq + 1, parts))) stopped.abort();
      seq++;
      misses = 0;
    } catch (error) {
      for (const part of waiting) addPart(parts, part);
      waiting = parts;
      if (++misses < MISSES) return;
      console.error(error);
      stopped.abort();
    }
  }
  const save = () => (saving = saveAfter(saving));
  const tell = (part: Part) => {
    addPart(waiting, part);
    onPart?.(part);
  };
  const timer = setInterval(() => void save(), EVERY);

  let end: { status: Status; until?: string };
  try {
    end = await steps(work, tell, stopped.signal);
  } catch (error) {
    if (!stopped.signal.aborted) console.error(error);
    end = { status: misses >= MISSES ? "interrupted" : stopped.signal.aborted ? "stopped" : "modelDown" };
  } finally {
    clearInterval(timer);
  }
  tell({ type: "end", ...end });
  for (let i = 0; i < 3 && waiting.length; i++) {
    if (i) await new Promise((done) => setTimeout(done, EVERY));
    await save();
  }
  await endRun(db, run.id, end.status);
  return end.status;
}

const soFar = async ({ db, run }: Work) =>
  toTurns(await readEntries(db, run.threadId, run.seq), [{ ...run, status: "working" }])[0]!.parts;

async function steps(
  work: Work,
  tell: (part: Part) => void,
  signal: AbortSignal,
): Promise<{ status: Status; until?: string }> {
  const { db, run, model, tools = {}, limits, onTool } = work;
  const now = await shown(tools);
  await db.transaction((tx) => renew(tx, run, model.id, now));
  // Since the last answer: how often the provider was busy, and whether it said that the request is too long.
  let [tries, tight] = [0, false];
  for (let step = 1; step <= STEPS;) {
    let sent = await readSent(db, run.threadId);
    if (tight || isFull(sent, model)) {
      tell({ type: "thinking" });
      const { threadId, userId } = run;
      const notes = await writeNotes(db, sent, { threadId, userId, about: run.id, model, limits, signal, tight });
      if (!notes && tight) return { status: "refused" };
      if (notes && "shorter" in notes && notes.shorter) {
        if (tight) return { status: "refused" };
        tight = true;
        continue;
      }
      if (notes && !notes.ok)
        return { status: notes.why, until: "until" in notes ? notes.until?.toISOString() : undefined };
      if (notes) {
        await startFromNotes(db, threadId, notes.cut);
        tight = false;
      }
      sent = await readSent(db, threadId);
    }
    const { request, size } = sent;

    const goOn = () => !signal.aborted;
    const held = await holdFor(db, { userId: run.userId, about: run.id, limits, model, size, goOn });
    if (!held.ok && signal.aborted) throw signal.reason;
    if (!held.ok) return { status: "limit", until: held.until?.toISOString() };

    const call = await callModel(held.model, run.threadId, request, { last: step === STEPS, tell, signal });
    const wait = call.trouble === "again" ? waitBefore(call.error, tries, TRIES) : undefined;
    const shorten = call.trouble === "tooLong" && !tight;
    // The answer, its cost and the end of the hold are one change: never one without the others. What was paid for is
    // counted even when the answer comes too late to be written down.
    const written = await db.transaction(async (tx) => {
      await bill(tx, held.id, call, { userId: run.userId, about: run.id, model, size });
      return appendTo(tx, run, wait === undefined && !shorten ? call.messages : []);
    });
    if (!written) return { status: "interrupted" };
    if (wait !== undefined || shorten) {
      console.error(call.error);
      // Whoever listens has heard a part of an answer that nobody will finish.
      if (call.text) tell({ type: "all", parts: await soFar(work) });
      tell({ type: "thinking" });
      tight ||= shorten;
      tries++;
      if (wait) await rest(wait, goOn);
      signal.throwIfAborted();
      continue;
    }
    if (call.error && (call.trouble === "refused" || call.trouble === "tooLong")) {
      console.error(call.error);
      return { status: "refused" };
    }
    if (call.error) throw call.error;
    [tries, tight] = [0, false];
    step++;
    if (call.cut) return { status: held.less ? "limit" : "interrupted" };

    const open = openCalls(call.messages);
    // A call that can't even be read is answered already: there is no such tool, or its input is no JSON. The model has
    // to hear it.
    if (!open.length && call.messages.at(-1)!.role === "tool") continue;
    if (!open.length) return { status: "done" };
    const asker = { db, userId: run.userId, threadId: run.threadId, signal };
    const results = await Promise.all(
      open.map(async (wanted) => {
        const startedAt = new Date();
        const { ok, text } = await use(tools, wanted.toolName, wanted.input, asker);
        onTool?.({ id: wanted.toolCallId, name: wanted.toolName, startedAt, endedAt: new Date(), failed: !ok });
        tell({ type: "result", id: wanted.toolCallId, ok, ...sourcesIn(ok, text) });
        return resultOf(wanted, ok, text);
      }),
    );
    if (!(await db.transaction((tx) => appendTo(tx, run, [{ role: "tool", content: results }]))))
      return { status: "interrupted" };
  }
  return { status: "interrupted" };
}
