import type { ToolCallPart } from "ai";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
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
import { resultPart, toTurns } from "../chat/view.ts";
import type { Limit } from "../usage/store.server.ts";
import { operate } from "./operate.server.ts";
import {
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
  takeWords,
  type Given,
  type Run,
} from "./store.server.ts";

/** Calls of the model for one answer, unless its setup says something else. The last time it has to answer with what it has. */
const STEPS = 30;
/** Pieces are saved this often. The page gets every word at once. */
const EVERY = 350;
/** While nothing new is there, it only looks this often whether somebody pressed stop. */
const LOOK = 1_000;

export interface Setup {
  model: Model;
  tools?: Record<string, Tool>;
  limits: Limit[];
  steps?: number;
  /** What the model should know before it starts. */
  begin?: (tx: Db, run: Run) => Promise<Given[]>;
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
    const over = await steps(db, run, setup, { tell, save, signal: gone.signal, late });
    if (over.status !== "working") onPart?.({ type: "end", ...over });
    return over.status;
  } catch (error) {
    // The run is somebody else's now, or the database is away. Then the next server goes on from the last step.
    if (error instanceof Lost) return undefined;
    throw error;
  } finally {
    clearInterval(timer);
    await saving.catch(() => {});
  }
}

class Stopped extends Error {}

const soFar = async (db: Db, run: Run) =>
  toTurns(await readEntries(db, run.threadId, run.seq), [run], await readOperations(db, [run.id]))[0]!.parts;

interface Going {
  tell: (part: Part) => void;
  save: () => Promise<void>;
  signal: AbortSignal;
  late: () => boolean;
}

async function steps(
  db: Db,
  run: Run,
  setup: (run: Run, model: string) => Setup | Promise<Setup>,
  going: Going,
): Promise<End> {
  const [thread] = await db.select().from(threads).where(eq(threads.id, run.threadId));
  const { model, tools = {}, limits, begin, steps: most = STEPS } = await setup(run, thread!.model);
  const { tell, save, signal, late } = going;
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
  const end = async (status: Status, when?: Date | null): Promise<End | undefined> => {
    await save();
    const until = when?.toISOString();
    const said = await finish(db, run, status, until);
    for (const text of said) tell({ type: "said", text });
    return said.length ? undefined : { status, ...(until && { until }) };
  };

  /** What the run waits for after these calls. Undefined when it goes on, also to its end because somebody pressed stop. */
  const runTools = async (calls: ToolCallPart[]) => {
    try {
      return await operate({ db, run, tools, tell, save, signal }, calls);
    } catch (error) {
      if (signal.reason instanceof Stopped) return undefined;
      throw error;
    }
  };

  for (let step = run.steps + 1; ;) {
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
      const waits = await runTools(open);
      if (waits) return { status: waits };
      continue;
    }
    // Words join between two steps, never between a call of a tool and its result: no provider takes that.
    const words = (await hasWords(db, run)) ? await mine(db, run, (tx) => takeWords(tx, run)) : [];
    for (const text of words) tell({ type: "said", text });
    if (words.length) continue;
    // The answer is there. A server that stopped right here had only the end left to write.
    if (request.messages.at(-1)!.role === "assistant" || step > most) {
      const over = await end("done");
      if (over) return over;
      step = Math.min(step, most);
      continue;
    }

    if (isFull(sent, model)) {
      tell({ type: "thinking" });
      const { threadId, userId } = run;
      const notes = await writeNotes(db, sent, { threadId, userId, about: run.id, model, limits, signal });
      if (notes?.ok) {
        await mine(db, run, (tx) => startFromNotes(tx, threadId, notes.cut));
        continue;
      }
      if (signal.aborted) continue;
      if (notes) return (await end(notes.why, "until" in notes ? notes.until : undefined))!;
    }
    const goOn = () => !signal.aborted && !late();
    const held = await holdFor(db, { userId: run.userId, limits, model, size, seconds: 600, goOn });
    if (!held.ok && held.soon && !goOn()) continue;
    if (!held.ok) return (await end("limit", held.until))!;
    const call = await callModel(held.model, run.threadId, request, { last: step >= most, tell, signal });
    // The answer, its cost and the end of the hold are one change: never one without the others. What was paid for is
    // counted even when another server has the run by now, and the answer comes too late to be written down.
    const written = await db.transaction(async (tx) => {
      await bill(tx, held.id, call, { userId: run.userId, about: run.id, model, size });
      if (!(await isMine(tx, run))) return false;
      await stepped(tx, run, call.messages);
      return true;
    });
    if (!written) throw new Lost();
    step++;
    if (call.error && !signal.aborted) {
      console.error(call.error);
      return (await end("modelDown"))!;
    }
    // Half an answer looks like a whole one, so the end is written here.
    if (call.error && signal.reason instanceof Stopped) return (await end("stopped"))!;
    if (call.error || signal.aborted || late()) continue;
    if (call.cut) return (await end(held.less ? "limit" : "interrupted"))!;
    const asked = openCalls(call.messages);
    const over = asked.length ? await runTools(asked) : await end("done");
    if (over) return typeof over === "string" ? { status: over } : over;
  }
}
