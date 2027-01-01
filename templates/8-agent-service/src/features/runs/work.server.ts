import type { ToolCallPart } from "ai";
import { eq } from "drizzle-orm";
import type { Db, Tx } from "../../server/db.server.ts";
import { bill, holdFor } from "../chat/bill.server.ts";
import { openCalls } from "../chat/calls.ts";
import { callModel } from "../chat/call.server.ts";
import type { Model } from "../chat/model.ts";
import { isFull, startFromNotes, writeNotes } from "../chat/notes.server.ts";
import { addPart, type Part, type Status } from "../chat/part.ts";
import { readSent, renew, shown } from "../chat/sent.server.ts";
import { readEntries } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import type { Tool } from "../chat/tool.server.ts";
import { rest, waitBefore, whyOf } from "../chat/trouble.ts";
import { resultPart, toTurns } from "../chat/view.ts";
import type { Limit } from "../usage/store.server.ts";
import type { Labels } from "../usage/tables.server.ts";
import { operate } from "./operate.server.ts";
import {
  callsOf,
  claim,
  finish,
  give,
  hasWords,
  isMine,
  Lost,
  mine,
  readOperations,
  release,
  savePiece,
  SECONDS,
  stepped,
  stillOn,
  stumbled,
  takeWords,
  type Given,
  type Run,
} from "./store.server.ts";

/** Calls of the model for one answer, unless its setup says something else. The last time it has to answer with what it has. */
const STEPS = 30;
/** So often it asks again when the provider is busy or the connection broke. That is about a minute. */
const TRIES = 5;
/** So many steps before the last one the model hears that it has to come to an end. */
const SOON = 3;
/** Tokens that the tools of one step may bring, for the room that a last answer needs. More is rare. */
const GROWS = 20_000;
/** Seconds that a model or a tool still gets when the server has to stop. A host kills it about ten seconds later. */
const GRACE = 2;
/** Pieces are saved this often. The page gets every word at once. */
const EVERY = 350;
/** While nothing new is there, it only looks this often whether somebody pressed stop. */
const LOOK = 1_000;

export interface Setup {
  model: Model;
  tools?: Record<string, Tool>;
  limits: Limit[];
  /** What the books say about its calls. */
  labels?: Labels;
  steps?: number;
  /** Whether its person may still act. Asked before every step and before its tools run: a no is a stop. */
  may?: () => Promise<boolean>;
  /** What the model should know before it starts. */
  begin?: (tx: Tx, run: Run) => Promise<Given[]>;
}

export interface Options {
  /** Hears every part at once. */
  onPart?: ((part: Part) => void) | undefined;
  /** After so many seconds it gives the run back between two steps. For hosts that stop a function after a while. */
  seconds?: number | undefined;
  /** The same, once this is given: the server is about to stop. */
  leave?: AbortSignal | undefined;
}

type End = { status: Status; until?: string };

/**
 * Takes a run and works on it until it is over, waits for a person, or the time is up. Everything it needs to know is
 * in the database, so it does not matter which server did the step before, or how that one ended. Undefined when there
 * is nothing to do, or another server took over.
 */
export async function work(
  db: Db,
  id: string,
  setup: (run: Run, model: string) => Setup | Promise<Setup>,
  { onPart, seconds = Infinity, leave }: Options = {},
): Promise<Status | undefined> {
  const run = await claim(db, id);
  if (!run) return undefined;
  const gone = new AbortController();
  // Stopped while it waited for a server: then it doesn't even begin.
  if (run.stop) gone.abort(new Stopped());
  const end = Date.now() + seconds * 1000;
  const late = () => Date.now() > end || !!leave?.aborted;
  const hurry = () => void setTimeout(() => gone.abort(new Leaving()), GRACE * 1000).unref();
  leave?.addEventListener("abort", hurry, { once: true });
  let [waiting, seq]: [Part[], number] = [[], 0];
  let [looked, kept] = [Date.now(), Date.now()];

  // One save at a time, in order. It also keeps the run ours, and hears when somebody presses stop.
  let saving = Promise.resolve();
  async function saveAfter(last: Promise<void>) {
    await last;
    const parts = waiting;
    waiting = [];
    const quiet = !parts.length && Date.now() - kept < (SECONDS * 1000) / 3;
    looked = Date.now();
    if (!quiet) kept = looked;
    if (!(await (quiet ? stillOn(db, run!) : savePiece(db, run!, ++seq, parts)))) gone.abort(new Stopped());
  }
  const save = () => (saving = saveAfter(saving));
  const tell = (part: Part) => {
    addPart(waiting, part);
    onPart?.(part);
  };
  const timer = setInterval(() => {
    if (waiting.length || Date.now() - looked >= LOOK) void save().catch((error: unknown) => gone.abort(error));
  }, EVERY);

  try {
    // Somebody was here before. Who listens gets what is there already, once and in one part.
    if (run.lease > 1) {
      const all: Part = { type: "all", parts: await soFar(db, run) };
      await savePiece(db, run, ++seq, [all]);
      onPart?.(all);
    }
    const over = await steps(db, run, setup, {
      tell,
      save,
      signal: gone.signal,
      quit: () => gone.abort(new Stopped()),
      late,
    });
    if (over.status !== "working") onPart?.({ type: "end", ...over });
    return over.status;
  } catch (error) {
    // The run is somebody else's now, or the database is away. Then the next server goes on from the last step.
    if (error instanceof Lost) return undefined;
    if (!(gone.signal.reason instanceof Leaving)) throw error;
    // Given back, so the next server goes on at once and doesn't take this for a crash.
    await saving.catch(() => {});
    await release(db, run).catch(() => {});
    return "working";
  } finally {
    leave?.removeEventListener("abort", hurry);
    clearInterval(timer);
    await saving.catch(() => {});
  }
}

class Stopped extends Error {}
class Leaving extends Error {}

const soFar = async (db: Db, run: Run) =>
  toTurns(await readEntries(db, run.threadId, run.seq), [run], await readOperations(db, [run.id]))[0]!.parts;

interface Going {
  tell: (part: Part) => void;
  save: () => Promise<void>;
  signal: AbortSignal;
  /** As if somebody had pressed stop. */
  quit: () => void;
  late: () => boolean;
}

async function steps(
  db: Db,
  run: Run,
  setup: (run: Run, model: string) => Setup | Promise<Setup>,
  going: Going,
): Promise<End> {
  const [thread] = await db.select().from(threads).where(eq(threads.id, run.threadId));
  const { model, tools = {}, limits, labels, begin, may, steps: most = STEPS } = await setup(run, thread!.model);
  const purse = { about: run.id, limits, labels };
  const { tell, save, signal, quit, late } = going;
  if (!run.steps || thread!.model !== model.id) {
    const now = await shown(tools);
    await mine(db, run, (tx) => renew(tx, run, model.id, now));
  }
  if (!run.steps && begin)
    for (const given of await mine(db, run, async (tx) => give(tx, run, await begin(tx, run)))) {
      tell({ type: "tool", id: given.callId, name: given.tool, about: "" });
      tell(resultPart(given));
    }
  /** Ends the run. Undefined when the person has written something more in the meantime: then it goes on. */
  const end = async (status: Status, why?: string, when?: Date | null): Promise<End | undefined> => {
    await save();
    const until = when?.toISOString();
    const said = await finish(db, run, status, { until, why });
    for (const text of said) tell({ type: "said", text });
    return said.length ? undefined : { status, ...(until && { until }) };
  };

  /** What the run waits for after these calls. Undefined when it goes on, also to its end because somebody pressed stop. */
  const runTools = async (calls: ToolCallPart[], left: number): Promise<End | undefined> => {
    try {
      const status = await operate(
        { db, run, tools, tell, save, signal, purse, left: left <= SOON ? left : undefined },
        calls,
      );
      return status === "stopped" ? await end(status) : status && { status };
    } catch (error) {
      if (signal.reason instanceof Stopped) return undefined;
      throw error;
    }
  };

  // Since the last answer: how often the provider was busy, also on the server before this one, and whether it said that the request is too long.
  let [tries, tight] = [run.tries, false];
  for (let step = run.steps + 1; ;) {
    if (may && !(await may())) quit();
    if (signal.reason instanceof Stopped) return (await end("stopped"))!;
    signal.throwIfAborted();
    if (late()) {
      await save();
      await release(db, run);
      return { status: "working" };
    }

    const sent = await readSent(db, run.threadId);
    const { request, size } = sent;
    const open = openCalls(request.messages);
    // Another server has asked for them, or this one before somebody decided.
    if (open.length) {
      const over = await runTools(open, most - step + 1);
      if (over) return over;
      continue;
    }
    // Words join between two steps, never between a call of a tool and its result: no provider takes that.
    const words = (await hasWords(db, run)) ? await mine(db, run, (tx) => takeWords(tx, run)) : [];
    for (const text of words) tell({ type: "said", text });
    if (words.length) continue;
    // The answer is there. A server that stopped right here had only the end left to write.
    const answered = request.messages.at(-1)!.role === "assistant";
    if (answered || step > most) {
      const over = await (answered ? end("done") : end("interrupted", "steps"));
      if (over) return over;
      step = Math.min(step, most);
      continue;
    }

    if (tight || isFull(sent, model)) {
      tell({ type: "thinking" });
      const paid = { threadId: run.threadId, userId: run.userId, about: run.id, labels, model, limits, signal, tight };
      const notes = await writeNotes(db, sent, paid);
      if (notes?.ok) {
        await mine(db, run, (tx) => startFromNotes(tx, run.threadId, notes.cut));
        tight = false;
        continue;
      }
      if (signal.aborted) continue;
      // Too long, and there is nothing left to shorten.
      if (!notes && tight) return (await end("refused", "too long"))!;
      if (notes && "shorter" in notes && notes.shorter) {
        if (tight) return (await end("refused", "too long"))!;
        tight = true;
        continue;
      }
      if (notes) return (await end(notes.why, "notes", "until" in notes ? notes.until : undefined))!;
    }
    const goOn = () => !signal.aborted && !late();
    const { userId } = run;
    const ask = { userId, about: run.id, labels, limits, model, size, seconds: 600, goOn };
    let held = await holdFor(db, { ...ask, grows: step > 1 ? Math.min(GROWS, size) : 0 });
    // The money is gone. Whoever paid for the work so far should get what came out of it, so there is a last short answer.
    const poor = !held.ok && !held.soon && step > 1;
    const [until, full] = held.ok ? [] : [held.until, held.full];
    if (poor) held = await holdFor(db, { ...ask, last: true });
    if (!held.ok && held.soon && !goOn()) continue;
    if (!held.ok) return (await end("limit", full, until ?? held.until))!;
    const call = await callModel(held.model, run.threadId, request, {
      last: poor || step >= most,
      tell,
      signal,
      // Without notes the request shows them all. An id stays one call for ever: a person who still has an old question in
      // front of them would say yes to another one.
      used: sent.thread.notes === null ? [] : await callsOf(db, run.threadId),
    });
    const { trouble } = call;
    const wait = trouble === "again" ? waitBefore(call.error, tries, TRIES) : undefined;
    const shorten = trouble === "tooLong" && !tight;
    // Half an answer is worth keeping when no other one comes.
    const keep = !call.error || signal.reason instanceof Stopped || (!!trouble && wait === undefined && !shorten);
    const over: Status | undefined =
      call.error && signal.reason instanceof Stopped
        ? "stopped"
        : trouble && keep
          ? trouble === "refused" || trouble === "tooLong"
            ? "refused"
            : "modelDown"
          : call.error
            ? undefined
            : poor || (call.cut && held.less)
              ? "limit"
              : call.cut
                ? "interrupted"
                : undefined;
    const why = trouble ? whyOf(call.error) : call.cut ? "length" : full;
    if (over) await save();
    // The answer, its cost and the end of the hold are one change: never one without the others. What was paid for is
    // counted even when another server has the run by now, and the answer comes too late to be written down.
    const written = await db.transaction(async (tx) => {
      await bill(tx, held.id, call, { userId, about: run.id, labels, model, size });
      if (!(await isMine(tx, run))) return false;
      if (keep) await stepped(tx, run, call.messages);
      else if (trouble) await stumbled(tx, run, tries + 1);
      // Half an answer looks like a whole one, so a server that takes over must never see it without its end.
      if (over) await finish(tx, run, over, { until: over === "limit" ? until?.toISOString() : undefined, why });
      return true;
    });
    if (!written) throw new Lost();
    if (trouble) console.error(`Run ${run.id}, step ${step}:`, call.error);
    if (over) return { status: over, ...(over === "limit" && until && { until: until.toISOString() }) };
    if (trouble) {
      // Whoever listens has heard a part of an answer that nobody will finish.
      if (call.text) tell({ type: "all", parts: await soFar(db, run) });
      tell({ type: "thinking" });
      tight ||= shorten;
      tries++;
      if (wait) await rest(wait, goOn);
      continue;
    }
    if (call.error) continue;
    step++;
    tries = 0;
    if (may && !(await may())) quit();
    if (signal.aborted || late()) continue;
    const asked = openCalls(call.messages);
    // A call that can't even be read is answered already: there is no such tool, or its input is no JSON. The model has
    // to hear it.
    if (!asked.length && call.messages.at(-1)!.role === "tool") continue;
    const ended = asked.length ? await runTools(asked, most - step + 1) : await end("done");
    if (ended) return ended;
  }
}
