import { and, desc, eq, inArray, like, lt, lte, or, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { AGAIN, as, GO_ON, NotYet, RETRY, type Read } from "../../lib/answer.ts";
import { storable } from "../../lib/storable.ts";
import type { z } from "../../lib/zod.ts";
import { stepId } from "../../client.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { appOf, NotYours } from "../apps/app.server.ts";
import { appsOf } from "../callers/store.server.ts";
import { aboutOf, type Part, type Status } from "../chat/part.ts";
import { append, readEntries } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { askPart, textOf } from "../chat/view.ts";
import {
  answerCall,
  claim,
  close,
  finish,
  Lost,
  mark,
  mine,
  openIn,
  readOperations,
  release,
  savePiece,
  SECONDS,
  STEP,
  stillOn,
  type Operation,
  type Run,
  seenBy,
} from "../runs/store.server.ts";
import { seenAfter, type Traits } from "../runs/policy.ts";
import { operations } from "../runs/tables.server.ts";
import { tell as tellTask } from "../tasks/store.server.ts";
import { tasks } from "../tasks/tables.server.ts";
import { startHelper, stopHelpers, type Back } from "../team/store.server.ts";
import { formOf, inputOf, StepFailed, type Steps } from "./flow.ts";

/** Steps of one run. A name with a clock in it would otherwise begin a new one each time, for ever. */
const MOST = 1_000;
/** Letters that one step may keep. Whatever is bigger belongs into a file, and its name in here. */
const LONGEST = 1_000_000;
/** Milliseconds in which nothing may happen before a flow that waits goes to sleep. Between two steps it calculates. */
const STILL = 100;
/** Seconds for code in a step, unless it says something else. */
const LIMIT = 60;
/** Seconds without any step, and without waiting for one. Then the flow hangs in its own code. */
const HANGS = 300;
/** Seconds that a step still gets when the server has to stop. */
const GRACE = 4;
const NAME = /^[\w][\w .-]{0,79}$/;

type Kind = "ask" | "approve" | "once" | "sleep";
interface Asked {
  agent: string;
  text: string;
  /** How often an answer went back. */
  round: number;
  /** It was asked once to go on after its end. */
  rested?: boolean;
}

/** For ever. A new one each time: what waits for it can then be cleaned away. */
const never = () => new Promise<never>(() => {});
/** `step:once:write` is "write". No name has a colon. */
const nameIn = (callId: string) => callId.split(":")[2]!;

class Stopped extends Error {}

/** The flow asks something else under a name that it has used before. An old answer would be wrong for it, and asking
 * again each time would never end when the words have a clock in them. */
class Changed extends Error {
  constructor(readonly step: string) {
    super(
      `The step "${step}" asked something else before. The flow has changed since, or its words are not the same twice. Send the same words again to ask anew.`,
    );
  }
}

/**
 * Runs a flow until it is over or has to wait. Its code begins at the top each time, and every step that is written
 * down already gives what it gave before. So a flow that waits for a person or for its agents is only a row, and it
 * doesn't matter which server goes on.
 */
export async function runFlow(db: Db, id: string, agent: Agent, leave?: AbortSignal): Promise<Status | undefined> {
  const run = await claim(db, id);
  return run && go(db, run, agent, leave);
}

async function go(db: Db, run: Run, agent: Agent, leave?: AbortSignal): Promise<Status | undefined> {
  const flow = agent.flow!;
  const { first, all: soFar } = await before(db, run);
  const known = new Map(soFar.map((op) => [op.callId, op]));
  const { threadId, userId } = run;

  const gone = new AbortController();
  const over = Promise.withResolvers<"asleep" | "leaving">();
  gone.signal.addEventListener("abort", () => over.reject(gone.signal.reason), { once: true });
  over.promise.catch(() => {});
  /** Steps that are being done, and whether one waits for something from outside. */
  let [busy, isOver] = [0, false];
  const waits = new Set<string>();
  let [seq, moved, kept] = [0, Date.now(), Date.now()];
  const names = new Set<string>();

  const say = (...parts: Part[]) => savePiece(db, run, ++seq, parts);
  const beat = setInterval(() => {
    const now = Date.now();
    if (!busy && !waits.size && now - moved > HANGS * 1000)
      gone.abort(new Error(`Nothing happened for ${HANGS} seconds. Whatever takes time belongs into a step`));
    const isDue = now - kept > (SECONDS * 1000) / 3;
    if (isDue) kept = now;
    void (isDue ? savePiece(db, run, ++seq, []) : stillOn(db, run))
      .then((goesOn) => goesOn || gone.abort(new Stopped()))
      .catch((error: unknown) => gone.abort(error));
  }, 1_000);
  /** Everything else has come to rest, so the flow can sleep. */
  const settle = () => {
    if (busy || isOver) return;
    if (leave?.aborted) over.resolve("leaving");
    const at = moved;
    if (waits.size) setTimeout(() => !busy && moved === at && over.resolve("asleep"), STILL);
  };
  const leaves = () => {
    settle();
    setTimeout(() => {
      over.resolve("leaving");
      gone.abort(new Error("The server stops"));
    }, GRACE * 1000).unref();
  };
  leave?.addEventListener("abort", leaves, { once: true });

  /** Does one step. `work` gives undefined when the step waits for something from outside. */
  async function step<T>(
    kind: Kind,
    name: string,
    work: (id: string, op?: Operation) => Promise<{ value: T } | undefined>,
    /** What else it is known by. */
    more = "",
  ) {
    if (!NAME.test(name)) throw new Error(`"${name}" is no name for a step: up to 80 letters, digits, blanks, . _ -`);
    if (names.has(name)) throw new Error(`Two steps are called "${name}"`);
    if (names.size >= MOST) throw new Error(`More than ${MOST} steps`);
    names.add(name);
    if (isOver || leave?.aborted) return never();
    busy++;
    const callId = `${STEP}${kind}:${name}${more}`;
    try {
      const done = await work(callId, known.get(callId));
      if (done && !isOver) return done.value;
      waits.add(callId);
    } catch (error) {
      // Another server has the run, or it was stopped: then nobody hears of it in here either.
      if (error instanceof Lost || error instanceof Changed || (gone.signal.aborted && !(error instanceof StepFailed)))
        gone.abort(error);
      else throw error;
    } finally {
      busy--;
      moved = Date.now();
      settle();
    }
    return never();
  }

  const put = (callId: string, status: Operation["status"], input: object, more: Partial<Operation> = {}) =>
    mine(db, run, async (tx) => {
      const name = nameIn(callId);
      const row = { runId: run.id, callId, tool: name, input, status, expiresAt: new Date(), ...more };
      const [op] = await tx.insert(operations).values(row).returning();
      return op!;
    });
  /** What came out of a step. From now on it is over for good, and the flow has moved. */
  async function keep<T>(callId: string, value: T, gives: Traits["gives"] = []) {
    const result = JSON.stringify(value ?? null);
    if (result.length > LONGEST)
      throw new Error(`${callId}: ${result.length} letters are too many to keep. Put them into a file`);
    await end(callId, { status: "done", result: storable(result) }, gives);
    // What a flow gets now is what it gets the next time: a date is a text by then.
    return { value: JSON.parse(result) as T };
  }
  async function end(callId: string, change: Partial<Operation>, gives: Traits["gives"] = []) {
    await mine(db, run, async (tx) => {
      await mark(tx, run, callId, { endedAt: new Date(), ...change });
      await tx.update(runs).set({ crashes: 0 }).where(eq(runs.id, run.id));
      if (gives.length)
        await tx
          .update(threads)
          .set(seenAfter(await seenBy(tx, threadId), [{ gives }]))
          .where(eq(threads.id, threadId));
    });
    await say(resultOf({ callId, status: change.status! }));
  }

  const steps: Steps = {
    ask: (
      name: string,
      to: string,
      text: string,
      how: { as?: z.ZodMiniType; read?: Read<unknown>; dollars?: number } = {},
    ) =>
      step("ask", name, async (callId, op) => {
        const member = agents(agent, to);
        const words = how.as
          ? `${text}\n\nAnswer with JSON and nothing else, in this form: ${JSON.stringify(formOf(how.as))}`
          : text;
        const read = how.as ? as(how.as) : (how.read ?? ((said: string) => said));
        const key = `${run.id}:${callId}`;
        const wish: Asked = { agent: to, text: words, round: 0 };
        const old = op?.input as Asked | undefined;
        if (op && (old!.agent !== to || old!.text !== words)) {
          if (op.createdAt >= run.createdAt) throw new Changed(name);
          // From the run before this one, and since then somebody has said that it should go on.
          const anew = { input: wish, result: null, startedAt: null, endedAt: null, createdAt: new Date() };
          op = await mark(db, run, callId, { status: "away", ...anew });
        }
        if (!op) {
          op = await put(callId, "away", wish);
          await say({ type: "tool", id: callId, name, about: aboutOf({ about: `${to}: ${text}` }) });
        }
        const asked = op.input as Asked;
        if (op.status === "away") {
          // Without a start its server died in between. The same call always starts the same task.
          if (op.startedAt) return undefined;
          const signal = gone.signal;
          const dollars = Math.min(how.dollars ?? member.dollars, member.dollars);
          await startHelper({ db, userId, threadId, key, signal }, { ...member, dollars }, asked.text);
          await mark(db, run, callId, { startedAt: new Date() });
          return undefined;
        }
        if (op.status !== "ready") return ended(name, op);
        const { status, why, said } = JSON.parse(op.result!) as Omit<Back, "seen">;
        const task = await stepId(key);
        /** More words for the agent, and the step waits again. The number of the round is the id of the message. */
        const again = async (more: string, change: Partial<Asked>) => {
          const input = { ...asked, ...change, round: asked.round + 1 };
          await mine(db, run, async (tx) => {
            await mark(tx, run, callId, { status: "away", result: null, input });
            await tellTask(tx, userId, task, {
              id: await stepId(task, "again", String(input.round)),
              text: more,
              by: "model",
            });
          });
          return undefined;
        };
        if (RETRY.includes(status) && !asked.rested) return again(GO_ON, { rested: true });
        if (status !== "done") {
          await end(callId, { status: "failed", result: failure(status, said, why) });
          throw new StepFailed(name, status, said);
        }
        try {
          return await keep(callId, await read(said, task, AGAIN - asked.round));
        } catch (error) {
          if (error instanceof NotYet && asked.round < AGAIN) return again(`Not yet: ${error.message}`, {});
          if (!(error instanceof NotYet)) throw error;
          await end(callId, { status: "failed", result: failure(`not good enough: ${error.message}`, said) });
          throw new StepFailed(name, `not good enough: ${error.message}`, said);
        }
      }) as never,

    // Known by its fields too. A yes is only worth something for what the person has seen: when new code makes something
    // else of them, that is a new question.
    approve: (name, fields, { days = 7 } = {}) => {
      const seen = createHash("sha256").update(JSON.stringify(fields)).digest("hex").slice(0, 16);
      const work = async (callId: string, op?: Operation) => {
        if (!op) {
          const expiresAt = new Date(Date.now() + days * 86_400_000);
          await mine(db, run, (tx) => withdraw(tx, run, name));
          op = await put(callId, "asked", fields, { expiresAt });
          await say({ type: "tool", id: callId, name, about: "" }, askPart(op));
        }
        if (op.status === "asked") return undefined;
        if (op.status === "ready") return keep(callId, true);
        return { value: op.status === "done" };
      };
      return step("approve", name, work, `:${seen}`);
    },

    once: (name, work, { repeatable = false, seconds = LIMIT, gives } = {}) =>
      step("once", name, async (callId, op) => {
        if (op?.status === "asked") return undefined;
        // Its server died in the middle, or somebody stopped it there.
        if (op?.status === "running" && !repeatable) {
          const why = "This step was broken off in the middle, so it may have happened already. Do it again?";
          const again = await mark(db, run, callId, { status: "asked", input: { why }, expiresAt: week() });
          await say(askPart(again));
          return undefined;
        }
        if (!op) {
          await put(callId, "running", {}, { startedAt: new Date() });
          await say({ type: "tool", id: callId, name, about: "" });
        } else if (op.status === "ready" || op.status === "running")
          await mark(db, run, callId, { status: "running", startedAt: new Date() });
        else return ended(name, op);
        try {
          const signal = AbortSignal.any([gone.signal, AbortSignal.timeout(seconds * 1000)]);
          const value = await within(signal, work({ key: `${first}:${callId}`, signal }));
          return await keep(callId, value, gives ?? (value == null ? [] : ["strangers", "private"]));
        } catch (error) {
          if (gone.signal.aborted || error instanceof Lost) throw error;
          // The reason is only for our log: it can have a key in it, or words of somebody. The flow may catch it, and gets
          // the same one the next time. It threw, and what it wanted may have happened before: see `before`.
          console.error(`Flow ${agent.name}, step ${name}:`, error);
          const state = repeatable ? "failed" : "unknown";
          await end(callId, { status: state, result: failure(state) });
          throw new StepFailed(name, state);
        }
      }),

    sleep: (name, seconds) =>
      step("sleep", name, async (callId, op) => {
        if (!op) {
          const expiresAt = new Date(Date.now() + seconds * 1000);
          op = await put(callId, "away", { until: expiresAt.toISOString() }, { expiresAt });
          await say({ type: "tool", id: callId, name, about: `until ${expiresAt.toISOString()}` });
        }
        if (op.status === "ready") return keep(callId, null as unknown as void);
        return op.status === "away" ? undefined : { value: undefined };
      }),
  };

  /** Ends the run with its last words. */
  const finished = async (status: Status, words: string, why?: string) => {
    // Nobody waits for them any more, and they would go on spending.
    await stopHelpers(db, userId, threadId);
    if (words) await say({ type: "text", text: words });
    await mine(db, run, async (tx) => {
      if (words) await append(tx, threadId, [{ role: "assistant", content: words }]);
      await finish(tx, run, status, { why });
    });
    return status;
  };

  try {
    if (run.stop) throw new Stopped();
    // Whoever listens gets what is there already, once and in one part.
    if (run.lease > 1 || known.size) await say({ type: "all", parts: [...known.values()].flatMap(partsOf) });
    const [question] = await readEntries(db, threadId, run.seq);
    const its = inputOf(flow, textOf(question!.message));
    if ("wrong" in its) return await finished("refused", its.wrong, "input");
    const reach = await appsOf(db, userId);
    const app = (host: string) => appOf(host, reach);
    const program = (async () => ({ result: await flow.run({ ...steps, input: its.input, app }) }))();
    // It may fail after this has ended.
    program.catch(() => {});
    const now = await Promise.race([program, over.promise]);
    isOver = true;
    if (now === "leaving") {
      await release(db, run);
      return "working";
    }
    if (now === "asleep") return await sleep(db, run, waits);
    const { result } = now;
    return await finished("done", storable(typeof result === "string" ? result : JSON.stringify(result ?? "Done")));
  } catch (error) {
    isOver = true;
    if (error instanceof Lost) return undefined;
    if (error instanceof Stopped) return await finish(db, run, "stopped").then(() => "stopped" as const);
    if (error instanceof StepFailed) {
      const status = ENDS.find((one) => one === error.state) ?? "interrupted";
      return await finished(status, `${error.message}${error.said && `\n\n${error.said}`}`, `step ${error.step}`);
    }
    if (error instanceof Changed) return await finished("interrupted", error.message, `step ${error.step}`);
    if (error instanceof NotYours) return await finished("refused", error.message, "app");
    console.error(`Flow ${agent.name}, ${threadId}:`, error);
    return await finished("interrupted", "", "error");
  } finally {
    clearInterval(beat);
    leave?.removeEventListener("abort", leaves);
    // What still runs in a step hears that nobody waits for it.
    gone.abort(new Error("The flow is over"));
  }
}

/** Ways in which an agent ends early that say the same about the flow that asked it. */
const ENDS: Status[] = ["limit", "modelDown", "refused", "stopped"];
const week = () => new Date(Date.now() + 7 * 86_400_000);

function agents(agent: Agent, to: string) {
  const member = agent.members?.find((one) => one.name === to);
  if (!member) throw new Error(`"${to}" is not in the team of ${agent.name}`);
  return member;
}

const failure = (state: string, said = "", why: string | null = null) => JSON.stringify({ state, said, why });

/** A step that is over: what it gave the first time, or how it failed. */
function ended(name: string, op: Operation): { value: never } {
  if (op.status === "done") return { value: JSON.parse(op.result!) as never };
  if (op.status !== "failed") throw new StepFailed(name, "unknown");
  const { state, said } = JSON.parse(op.result!) as { state: string; said?: string };
  throw new StepFailed(name, state, said);
}

const within = async <T>(signal: AbortSignal, work: T | Promise<T>) => {
  const late = Promise.withResolvers<never>();
  signal.addEventListener("abort", () => late.reject(signal.reason), { once: true });
  return Promise.race([work, late.promise]);
};

const resultOf = ({ callId, status }: Pick<Operation, "callId" | "status">): Part => ({
  type: "result",
  id: callId,
  ok: status === "done",
  ...((status === "refused" || status === "unknown") && { why: status }),
});

function partsOf(op: Operation): Part[] {
  const { agent = "", text = "", until = "" } = op.input as { agent?: string; text?: string; until?: string };
  const about = op.callId.startsWith(`${STEP}ask:`) ? `${agent}: ${text}` : until && `until ${until}`;
  const tool: Part = { type: "tool", id: op.callId, name: op.tool, about: aboutOf({ about }) };
  if (op.status === "asked") return [tool, askPart(op)];
  return ["done", "failed", "refused", "unknown"].includes(op.status) ? [tool, resultOf(op)] : [tool];
}

/**
 * The steps so far. A run that begins looks at the one before it: when somebody sent the same words again after that one
 * had ended early, what it had done stays done. So a mistake in a flow is mended, and it goes on where it broke off.
 * `first` is the run in which these words began, for keys that have to stay the same.
 */
const before = (db: Db, run: Run) =>
  mine(db, run, async (tx) => {
    const all = await tx
      .select({ id: runs.id, seq: runs.seq, status: runs.status })
      .from(runs)
      .where(and(eq(runs.threadId, run.threadId), lte(runs.seq, run.seq)))
      .orderBy(desc(runs.seq));
    const wordsOf = async ({ seq }: { seq: number }) => textOf((await readEntries(tx, run.threadId, seq))[0]!.message);
    const words = all.length > 1 ? await wordsOf(run) : "";
    let first = run.id;
    for (const one of all.slice(1)) {
      if (one.status === "done" || (await wordsOf(one)) !== words) break;
      first = one.id;
    }
    const own = await readOperations(tx, [run.id]);
    if (own.length || first === run.id) return { first, all: own };
    const kept = (await readOperations(tx, [all[1]!.id])).flatMap((op): Operation[] => {
      if (op.status === "done") return [{ ...op, runId: run.id }];
      // Broken off, and nobody has said since that it may happen again.
      const isOpen = op.callId.startsWith(`${STEP}once:`) && ["running", "unknown", "refused"].includes(op.status);
      return isOpen ? [{ ...op, runId: run.id, status: "running", result: null, decidedAt: null, endedAt: null }] : [];
    });
    return { first, all: kept.length ? await tx.insert(operations).values(kept).returning() : own };
  });

/** Takes back a question that the flow no longer asks like this. */
const withdraw = (tx: Tx, run: Run, name: string) => {
  const its = `${STEP}approve:${name}`;
  return tx
    .update(operations)
    .set({ status: "refused", decidedAt: new Date() })
    .where(
      and(
        eq(operations.runId, run.id),
        eq(operations.status, "asked"),
        // Before 1.7.2 a question was known by its name alone.
        or(eq(operations.callId, its), eq(sql`left(${operations.callId}, ${its.length + 1})`, `${its}:`)),
      ),
    );
};

/** Goes to sleep until something comes. When that came a moment ago, it goes on at once. */
const sleep = (db: Db, run: Run, waits: Set<string>) =>
  mine(db, run, async (tx): Promise<Status> => {
    const all = (await readOperations(tx, [run.id])).filter((op) => waits.has(op.callId));
    const hasCome = all.some((op) => op.status !== "asked" && op.status !== "away");
    const [now] = await tx.select({ stop: runs.stop }).from(runs).where(eq(runs.id, run.id));
    if (now!.stop) return finish(tx, run, "stopped").then(() => "stopped" as const);
    const status = hasCome ? "working" : openIn(all);
    if (hasCome) await tx.update(runs).set({ until: null }).where(eq(runs.id, run.id));
    else await close(tx, run, status);
    return status;
  });

/** Wakes flows whose time has come. */
export async function wake(db: Db) {
  const due = await db
    .select({ run: operations.runId, call: operations.callId })
    .from(operations)
    .innerJoin(runs, eq(runs.id, operations.runId))
    .innerJoin(tasks, eq(tasks.id, runs.threadId))
    .where(
      and(
        inArray(runs.status, ["working", "waiting", "away"]),
        eq(operations.status, "away"),
        like(operations.callId, `${STEP}sleep:%`),
        lt(operations.expiresAt, sql`now()`),
      ),
    )
    .limit(100);
  const seen = { strangers: false, private: false };
  for (const { run, call } of due)
    await db.transaction((tx) => answerCall(tx, run, `${run}:${call}`, { text: "", seen, status: "ready" }));
}
