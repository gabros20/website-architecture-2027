import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openCalls } from "../chat/calls.ts";
import { callModel } from "../chat/call.server.ts";
import type { Model } from "../chat/model.ts";
import { tooLong, startFromNotes, writeNotes } from "../chat/notes.server.ts";
import { addPart, type Part, type Status } from "../chat/part.ts";
import { readSent, renew, shown } from "../chat/sent.server.ts";
import { readEntries } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import type { Tool } from "../chat/tool.server.ts";
import { resultPart, toTurns } from "../chat/view.ts";
import { costOf, mostOf, tokensIn } from "../usage/cost.ts";
import { hold, record, settle, type Limit } from "../usage/store.server.ts";
import type { Given } from "./begin.server.ts";
import { operate } from "./operate.server.ts";
import {
  claim,
  finish,
  give,
  isMine,
  Lost,
  mine,
  readOperations,
  release,
  savePiece,
  stepped,
  takeWords,
  type Run,
} from "./store.server.ts";

/** Calls of the model for one answer, unless its setup says something else. The last time it has to answer with what it has. */
const STEPS = 30;
/** Pieces are saved this often. The page gets every word at once. */
const EVERY = 350;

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
  { onPart, seconds = Infinity }: Options = {},
): Promise<Status | undefined> {
  const run = await claim(db, id);
  if (!run) return undefined;
  const gone = new AbortController();
  // Stopped while it waited for a server: then it doesn't even begin.
  if (run.stop) gone.abort(new Stopped());
  const late = Date.now() + seconds * 1000;
  let [waiting, seq]: [Part[], number] = [[], 0];

  // One save at a time, in order. It also keeps the run ours, and hears when somebody presses stop.
  let saving = Promise.resolve();
  async function saveAfter(last: Promise<void>) {
    await last;
    const parts = waiting;
    waiting = [];
    if (!(await savePiece(db, run!, ++seq, parts))) gone.abort(new Stopped());
  }
  const save = () => (saving = saveAfter(saving));
  const tell = (part: Part) => {
    addPart(waiting, part);
    onPart?.(part);
  };
  const timer = setInterval(() => void save().catch((error: unknown) => gone.abort(error)), EVERY);

  try {
    // Somebody was here before. Who listens gets what is there already, once and in one part.
    if (run.lease > 1) {
      const all: Part = { type: "all", parts: await soFar(db, run) };
      await savePiece(db, run, ++seq, [all]);
      onPart?.(all);
    }
    const end = await steps(db, run, setup, { tell, save, signal: gone.signal, late });
    if (end.status !== "working") onPart?.({ type: "end", ...end });
    return end.status;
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
  late: number;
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

  for (let step = run.steps + 1; ;) {
    if (signal.reason instanceof Stopped) return (await end("stopped"))!;
    signal.throwIfAborted();
    if (Date.now() > late) {
      await save();
      await release(db, run);
      return { status: "working" };
    }

    for (const text of await mine(db, run, (tx) => wordsIfClosed(tx, run))) tell({ type: "said", text });
    const sent = await readSent(db, run.threadId);
    const { request, size } = sent;
    const open = openCalls(request.messages);
    if (open.length) {
      try {
        const waits = await operate({ db, run, tools, tell, save, signal }, open);
        if (waits) return { status: waits };
      } catch (error) {
        if (signal.reason instanceof Stopped) continue;
        throw error;
      }
      continue;
    }
    // The answer is there. A server that stopped right here had only the end left to write.
    if (request.messages.at(-1)!.role === "assistant" || step > most) {
      const over = await end("done");
      if (over) return over;
      step = Math.min(step, most);
      continue;
    }

    if (tooLong(sent, model)) {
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
    const held = await hold(db, run.userId, limits, mostOf(size, model.output, model.price));
    if (!held.ok) return (await end("limit", held.until))!;
    const call = await callModel(model, run.threadId, request, { last: step >= most, tell, signal });
    // The answer, its cost and the end of the hold are one change: never one without the others. What was paid for is
    // counted even when another server has the run by now, and the answer comes too late to be written down.
    const written = await db.transaction(async (tx) => {
      const tokens = call.tokens ?? { fresh: size, cached: 0, written: 0, output: tokensIn(call.text) };
      const cost = call.reached ? (call.cost ?? costOf(tokens, model.price)) : 0;
      await settle(tx, held.id, cost);
      const reported = call.cost !== undefined;
      if (call.reached)
        await record(tx, { userId: run.userId, about: run.id, model: model.id, ...tokens, cost, reported });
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
    if (!call.error && !openCalls(call.messages).length) {
      const over = await end("done");
      if (over) return over;
    }
  }
}

/** Words join between two steps, never between a call of a tool and its result: no provider takes that. */
const wordsIfClosed = async (tx: Db, run: Run) =>
  openCalls((await readEntries(tx, run.threadId, run.seq)).map((e) => e.message)).length ? [] : takeWords(tx, run);
