import type { ToolCallPart } from "ai";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Part } from "../chat/part.ts";
import { wordsOf } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { check, use, type Tool } from "../chat/tool.server.ts";
import { askPart, resultPart } from "../chat/view.ts";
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
}

/** Does what the model asked for. When a person has to decide about something first, or helpers are at it, it says so. */
export async function operate(work: Work, calls: ToolCallPart[]) {
  const { db, run, tools, tell } = work;
  const all = await prepare(work, calls);
  for (const op of all)
    if (op.status === "asked") tell(askPart(op));
    else if (op.status !== "ready") tell(resultPart(op));

  // What only reads runs side by side. What changes something runs in turn, in the order the model wanted.
  const ready = all.filter((op) => op.status === "ready");
  const reads = (op: Operation) => tools[op.tool]?.risk === "read";
  await Promise.all(ready.filter(reads).map((op) => perform(work, op)));
  for (const op of ready.filter((o) => !reads(o))) await perform(work, op);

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
          const may = tool && policy({ ...tool, sends }, seen, always.has(call.toolName));
          const how =
            may === "run"
              ? { status: "ready" as const }
              : may === "ask"
                ? { status: "asked" as const }
                : may === "refuse"
                  ? { status: "refused" as const, result: "This tool is switched off." }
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
    return calls.map((call) => rows.find((op) => isFor(op, call))!);
  });

/** Runs one call: first "it is running", then the tool, then what came out. */
async function perform({ db, run, tools, tell, signal }: Work, op: Operation) {
  // Somebody pressed stop while the one before was at work.
  signal.throwIfAborted();
  // A yes that had to wait for the other questions is no yes for ever.
  if (op.decidedAt && op.expiresAt < new Date()) {
    tell(resultPart(await mark(db, run, op.callId, { status: "refused", result: LATE })));
    return;
  }
  await mark(db, run, op.callId, { status: "running", lease: run.lease, startedAt: new Date() });
  const asker = { db, userId: run.userId, threadId: run.threadId, key: `${run.id}:${op.callId}`, signal };
  const { ok, text, later } = await use(tools, op.tool, op.input, asker);
  if (later) {
    await mark(db, run, op.callId, { status: "away" });
    await later.begin();
    return;
  }
  const done = await mark(db, run, op.callId, { status: ok ? "done" : "failed", result: text, endedAt: new Date() });
  tell(resultPart(done));
}
