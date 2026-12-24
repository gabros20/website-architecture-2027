import type { ToolCallPart } from "ai";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { resultOf } from "../chat/calls.ts";
import type { Part } from "../chat/part.ts";
import { append, wordsOf } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { check, use, type Tool } from "../chat/tool.server.ts";
import { askPart, resultPart } from "../chat/view.ts";
import { mayRepeat, policy, seenAfter } from "./policy.ts";
import { answersTo, expiry, mine, readOperations, rulesOf, seenBy, type Operation, type Run } from "./store.server.ts";
import { operations } from "./tables.server.ts";

const UNKNOWN =
  "The server stopped while this was running, so it may or may not have happened. Don't do it again. Find out, or tell the person.";

interface Work {
  db: Db;
  run: Run;
  tools: Record<string, Tool>;
  tell: (part: Part) => void;
  /** Saves what was told so far. Before the state of the run changes, or somebody misses the last words. */
  save: () => Promise<void>;
  signal: AbortSignal;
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
  const done = await answersTo(db, run, calls);
  if (!Array.isArray(done)) return done;
  const content = calls.map((call, i) => resultOf(call, done[i]!.status === "done", done[i]!.result ?? ""));
  await mine(db, run, (tx) => append(tx, run.threadId, [{ role: "tool", content }]));
  return undefined;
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
    const fresh = calls.filter((call) => !known.some((op) => op.callId === call.toolCallId));
    if (fresh.length) {
      const checked = fresh.map((call) => ({ call, ...check(tools, call.toolName, call.input) }));
      const seen = seenAfter(
        await seenBy(tx, run.threadId),
        checked.flatMap(({ tool }) => (tool ? [tool] : [])),
      );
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
    const wanted = calls.map((call) => call.toolCallId);
    const rows = await tx
      .select()
      .from(operations)
      .where(and(eq(operations.runId, run.id), inArray(operations.callId, wanted)));
    return calls.map((call) => rows.find((op) => op.callId === call.toolCallId)!);
  });

/** Runs one call: first "it is running", then the tool, then what came out. */
async function perform({ db, run, tools, tell, signal }: Work, op: Operation) {
  const row = and(eq(operations.runId, run.id), eq(operations.callId, op.callId));
  await mine(db, run, (tx) =>
    tx.update(operations).set({ status: "running", lease: run.lease, startedAt: new Date() }).where(row),
  );
  const asker = { db, userId: run.userId, threadId: run.threadId, key: `${run.id}:${op.callId}`, signal };
  const { ok, text, later } = await use(tools, op.tool, op.input, asker);
  if (later) {
    await mine(db, run, (tx) => tx.update(operations).set({ status: "away" }).where(row));
    await later.begin();
    return;
  }
  const [done] = await mine(db, run, (tx) =>
    tx
      .update(operations)
      .set({ status: ok ? "done" : "failed", result: text, endedAt: new Date() })
      .where(row)
      .returning(),
  );
  tell(resultPart(done!));
}
