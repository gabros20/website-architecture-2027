import { and, eq, gt, inArray, lt } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { runs } from "../chat/tables.server.ts";
import { tasks } from "../tasks/tables.server.ts";
import { sendTrace } from "../usage/trace.server.ts";
import { readOperations } from "./store.server.ts";

/** Whoever asked for this task, up to the first one. `call` is "the run:the call of its tool". */
async function aboveOf(db: Db, call: string | null) {
  const [run, id] = split(call);
  if (!run || !id) return {};
  let top = run;
  for (;;) {
    const [up] = await db
      .select({ call: tasks.call })
      .from(runs)
      .innerJoin(tasks, eq(tasks.id, runs.threadId))
      .where(eq(runs.id, top));
    const [next] = split(up?.call ?? null);
    if (!next) return { above: { run, call: call! }, top };
    top = next;
  }
}
const split = (call: string | null) => [call?.slice(0, 36), call?.slice(37)];

/** The service was away. Until then nobody asks it again. */
let pause = 0;

/**
 * Sends the answers that are over to a service for traces, when there is one: every call of a model and of a tool, with
 * its time and its cost, and helpers below the call that asked for them. It reads the rows and not the memory of a
 * server, so an answer whose server died gets there as well. They wait a minute, because the model may still write notes.
 */
export async function sendTraces(db: Db, now = new Date()) {
  if (!env().OTEL_EXPORTER_OTLP_ENDPOINT || now.getTime() < pause) return;
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  // Whoever marks a run sends it, so ten servers don't send everything ten times.
  const next = db
    .select({ id: runs.id })
    .from(runs)
    .where(and(eq(runs.traced, false), lt(runs.endedAt, ago(1)), gt(runs.endedAt, ago(60))))
    .limit(20)
    .for("update", { skipLocked: true });
  const over = await db.update(runs).set({ traced: true }).where(inArray(runs.id, next)).returning();
  for (const [i, run] of over.entries()) {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, run.threadId));
    const used = await readOperations(db, [run.id]);
    const there = await sendTrace(db, {
      run: { ...run, endedAt: run.endedAt! },
      agent: task?.agent,
      isTool: (name) => name === "look_back" || !!task?.tools.includes(name),
      tools: used.flatMap(({ callId, tool, startedAt, endedAt, status }) =>
        startedAt
          ? [{ id: callId, name: tool, startedAt, endedAt: endedAt ?? run.endedAt!, failed: status !== "done" }]
          : [],
      ),
      ...(await aboveOf(db, task?.call ?? null)),
    });
    if (there) continue;
    // In a minute we try again, for an hour.
    pause = now.getTime() + 60_000;
    const left = over.slice(i).map((one) => one.id);
    await db.update(runs).set({ traced: false }).where(inArray(runs.id, left));
    return;
  }
}
