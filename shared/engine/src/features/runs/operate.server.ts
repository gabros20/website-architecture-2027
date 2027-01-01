import type { ToolCallPart } from "ai";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import type { Purse } from "../usage/pay.server.ts";
import type { Part } from "../chat/part.ts";
import { wordsOf } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { check, use, type Tool } from "../chat/tool.server.ts";
import { askPart, EACH, resultPart } from "../chat/view.ts";
import { mayRepeat, policy, seenAfter } from "./policy.ts";
import {
  expiry,
  isFor,
  LATE,
  mark,
  mine,
  readOperations,
  rulesOf,
  seenBy,
  writeResults,
  UNKNOWN,
  type Operation,
  type Run,
} from "./store.server.ts";
import { operations } from "./tables.server.ts";

interface Work {
  db: Db;
  run: Run;
  tools: Record<string, Tool>;
  tell: (part: Part) => void;
  /** Saves what was told so far. Before the state of the run changes, or somebody misses the last words. */
  save: () => Promise<void>;
  signal: AbortSignal;
  /** How many more times the model may be called. Only when it should know. */
  left?: number | undefined;
  /** What a tool counts against that costs money itself. */
  purse: Purse;
}

/** Does what the model asked for. When a person has to decide about something first, or helpers are at it, it says so. */
export async function operate(work: Work, calls: ToolCallPart[]) {
  const { db, run, tools, tell } = work;
  const { all, isNew } = await prepare(work, calls);
  for (const op of all)
    if (op.status === "asked") tell(askPart(op));
    else if (op.status !== "ready") tell(resultPart(op));

  // In the order the model wanted, because a check may rest on the change before it. Reads change nothing, so those next
  // to each other run side by side, and nobody waits for one. What comes after a question about a change, or after a
  // long command, stays "ready" and has its turn when that is over.
  let side: Promise<unknown>[] = [];
  for (const one of all) {
    // It had to wait, for a person, for helpers or for another server. Meanwhile other things may be true.
    const op = one.status === "ready" && !isNew(one) ? await askAgain(work, one) : one;
    const isReady = op.status === "ready";
    if (tools[op.tool]?.risk === "read") {
      if (isReady) side.push(perform(work, op));
      continue;
    }
    await Promise.all(side);
    side = [];
    if (op.status === "asked" || (isReady && !(await perform(work, op)))) break;
  }
  await Promise.all(side);

  await work.save();
  return writeResults(db, run, calls, work.left);
}

/** Writes down every call before anything happens, and what may happen with it. After a crash it finds them here. */
const prepare = ({ db, run, tools }: Work, calls: ToolCallPart[]) =>
  mine(db, run, async (tx) => {
    const known = await readOperations(tx, [run.id]);
    const lost = known.filter((op) => op.status === "running" || op.status === "away");
    for (const op of lost) {
      const again = Object.hasOwn(tools, op.tool) && mayRepeat(tools[op.tool]!);
      await tx
        .update(operations)
        .set(again ? { status: "ready" } : { status: "unknown", result: UNKNOWN })
        .where(and(eq(operations.runId, run.id), eq(operations.callId, op.callId)));
    }
    const fresh = calls.filter((call) => !known.some((op) => isFor(op, call)));
    if (fresh.length) {
      const checked = fresh.map((call) => ({ call, ...check(tools, call.toolName, call.input) }));
      const before = await seenBy(tx, run.threadId);
      const seen = seenAfter(
        before,
        checked.flatMap(({ tool }) => (tool ? [tool] : [])),
      );
      if (seen.strangers !== before.strangers || seen.private !== before.private)
        await tx.update(threads).set(seen).where(eq(threads.id, run.threadId));
      const always = await rulesOf(tx, run.userId);
      const said = checked.some(({ tool }) => typeof tool?.sends === "function") ? await wordsOf(tx, run.threadId) : "";
      const start = Date.now();
      await tx.insert(operations).values(
        checked.map(({ call, tool, input, problem }, i) => {
          const sends = typeof tool?.sends === "function" ? tool.sends(input, said) : tool?.sends;
          const may = tool && policy({ ...tool, sends }, seen, always.get(call.toolName) === shapeOf(tool));
          const how =
            may === "run"
              ? { status: "ready" as const }
              : may === "ask"
                ? { status: "asked" as const, shape: shapeOf(tool!) }
                : may === "refuse"
                  ? { status: "refused" as const, result: OFF }
                  : { status: "failed" as const, result: problem };
          return {
            runId: run.id,
            callId: call.toolCallId,
            tool: call.toolName,
            input: call.input ?? {},
            expiresAt: expiry(),
            // Their order is the order of the model.
            createdAt: new Date(start + i),
            ...how,
          };
        }),
      );
    }
    const rows = await readOperations(tx, [run.id]);
    return {
      all: calls.map((call) => rows.find((op) => isFor(op, call))!),
      isNew: (op: Operation) => fresh.some((call) => isFor(op, call)),
    };
  });

/** What a person says yes to besides the input: what the tool says that it does, and what it may. New code under the
 * same words is not seen. */
export const shapeOf = ({ about, risk, sends, gives, input, schema }: Tool) =>
  (risk === "confirm_each" ? EACH : "") +
  createHash("sha256")
    .update(JSON.stringify([about, risk, typeof sends === "function" || sends, gives, schema ?? z.toJSONSchema(input)]))
    .digest("hex")
    .slice(0, 16);

const OFF = "This tool is switched off.";
const CHANGED =
  "This did not happen: the tool has changed since the person said yes. Ask for it again if it is still needed.";

/** Whether a call that was ready may still run, right before it does. */
async function askAgain({ db, run, tools, tell }: Work, op: Operation) {
  const { tool, input } = check(tools, op.tool, op.input);
  // Gone, or it wants another input now: running it says so to the model.
  if (!tool) return op;
  const sends = typeof tool.sends === "function" ? tool.sends(input, await wordsOf(db, run.threadId)) : tool.sends;
  const rules = await rulesOf(db, run.userId);
  const may = policy({ ...tool, sends }, await seenBy(db, run.threadId), rules.get(op.tool) === shapeOf(tool));
  const no = (result: string) => mark(db, run, op.callId, { status: "refused", result });
  let now = op;
  if (may === "refuse") now = await no(OFF);
  else if (op.decidedAt && op.shape !== shapeOf(tool)) now = await no(CHANGED);
  else if (may === "ask" && !op.decidedAt)
    now = await mark(db, run, op.callId, { status: "asked", shape: shapeOf(tool), expiresAt: expiry() });
  if (now.status === "asked") tell(askPart(now));
  else if (now.status === "refused") tell(resultPart(now));
  return now;
}

/** Runs one call: first "it is running", then the tool, then what came out. False when the next one has to wait. */
async function perform({ db, run, tools, tell, signal, purse }: Work, op: Operation): Promise<boolean> {
  // Somebody pressed stop while the one before was at work.
  signal.throwIfAborted();
  // A yes that had to wait for the other questions is no yes for ever.
  if (op.decidedAt && op.expiresAt < new Date()) {
    tell(resultPart(await mark(db, run, op.callId, { status: "refused", result: LATE })));
    return true;
  }
  await mark(db, run, op.callId, { status: "running", lease: run.lease, startedAt: new Date() });
  const asker = { db, userId: run.userId, threadId: run.threadId, key: `${run.id}:${op.callId}`, signal, purse };
  const { ok, text, later } = await use(tools, op.tool, op.input, asker);
  if (later) {
    await mark(db, run, op.callId, { status: "away" });
    await later.begin();
    return !later.inTurn;
  }
  const done = await mark(db, run, op.callId, { status: ok ? "done" : "failed", result: text, endedAt: new Date() });
  tell(resultPart(done));
  return true;
}
