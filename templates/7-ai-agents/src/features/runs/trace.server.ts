import { and, asc, desc, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { en } from "../../words/en.ts";
import { aboutOf } from "../chat/part.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { plans, tasks } from "../team/tables.server.ts";
import { total } from "../usage/cost.ts";
import { spent } from "../usage/store.server.ts";
import { usage } from "../usage/tables.server.ts";
import { sendTrace } from "../usage/trace.server.ts";
import { readOperations } from "./store.server.ts";
import type { Trace } from "./trace.ts";

/** The runs of the helpers that one run sent. */
const helpersOf = (db: Db, id: string) =>
  db
    .select({ title: tasks.title, run: tasks.runId, call: plans.call })
    .from(tasks)
    .innerJoin(plans, eq(plans.id, tasks.planId))
    .where(eq(plans.runId, id))
    .orderBy(asc(tasks.place));

/** What runs cost, by their id. */
const costsOf = async (db: Db, ids: string[]) =>
  new Map(
    (
      await db
        .select({ run: usage.about, ...spent })
        .from(usage)
        .where(inArray(usage.about, ids))
        .groupBy(usage.about)
    ).map(({ run, ...its }) => [run, its]),
  );

/** One answer of this person, step by step. Undefined when there is none, or it is somebody else's. */
export async function readTrace(db: Db, userId: string, id: string): Promise<Trace | undefined> {
  const [found] = await db
    .select({ id: runs.id, thread: runs.threadId, title: threads.title, status: runs.status, at: runs.createdAt })
    .from(runs)
    .innerJoin(threads, eq(threads.id, runs.threadId))
    .where(and(eq(runs.id, id), eq(runs.userId, userId)));
  if (!found) return undefined;
  const calls = await db.select().from(usage).where(eq(usage.about, id));
  const used = await readOperations(db, [id]);
  const sent = await helpersOf(db, id);
  const costs = await costsOf(
    db,
    sent.flatMap(({ run }) => run ?? []),
  );
  const steps: Trace["steps"] = [
    ...calls.map(({ id: call, model, task, first, fresh, cached, written, output, cost, guessed, failed, ...row }) => ({
      kind: "model" as const,
      id: call,
      start: row.startedAt ?? row.createdAt,
      end: row.createdAt,
      failed,
      model,
      task,
      first,
      tokens: { fresh, cached, written, output },
      cost,
      guessed,
    })),
    ...used.map(({ callId, tool, input, status, createdAt, startedAt, endedAt }) => {
      const start = startedAt ?? createdAt;
      return {
        kind: "tool" as const,
        id: callId,
        start,
        // One that is still at it has taken until now.
        end: endedAt ?? (status === "running" || status === "away" ? new Date() : start),
        failed: status === "failed" || status === "unknown",
        tool,
        about: aboutOf(input),
        status,
        helpers: sent.flatMap(({ title, run, call }) =>
          run && call === `${id}:${callId}` ? [{ title, run, ...(costs.get(run) ?? total([])) }] : [],
        ),
      };
    }),
  ];
  return { ...found, steps: steps.toSorted((a, b) => a.start.getTime() - b.start.getTime()) };
}

/** The newest answers of a person, with what they and their helpers cost. */
export async function listRuns(db: Db, userId: string, most = 50) {
  const rows = await db
    .select({ id: runs.id, title: threads.title, status: runs.status, at: runs.createdAt, steps: runs.steps })
    .from(runs)
    .innerJoin(threads, eq(threads.id, runs.threadId))
    .where(and(eq(runs.userId, userId), isNull(threads.from)))
    .orderBy(desc(runs.createdAt))
    .limit(most);
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const helpers = await db
    .select({ run: tasks.runId, above: plans.runId })
    .from(tasks)
    .innerJoin(plans, eq(plans.id, tasks.planId))
    .where(inArray(plans.runId, ids));
  const costs = await costsOf(db, [...ids, ...helpers.flatMap(({ run }) => run ?? [])]);
  const own = (id: string) => [id, ...helpers.flatMap(({ run, above }) => (above === id && run ? [run] : []))];
  return rows.map((row) => ({ ...row, ...total(own(row.id).flatMap((run) => costs.get(run) ?? [])) }));
}

/** The service was away. Until then nobody asks it again. */
let pause = 0;

/**
 * Sends the answers that are over to a service for traces, when there is one. The clock calls it, so an answer whose
 * server died gets there as well. They wait a minute: after an answer the model may still write notes.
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
    const [from] = await db
      .select({ run: plans.runId, call: plans.call })
      .from(tasks)
      .innerJoin(plans, eq(plans.id, tasks.planId))
      .where(eq(tasks.runId, run.id));
    const used = await readOperations(db, [run.id]);
    const there = await sendTrace(db, {
      run: { ...run, endedAt: run.endedAt! },
      isTool: (name) => Object.hasOwn(en.chat.tools, name),
      tools: used.flatMap(({ callId, tool, startedAt, endedAt, status }) =>
        startedAt
          ? [{ id: callId, name: tool, startedAt, endedAt: endedAt ?? run.endedAt!, failed: status !== "done" }]
          : [],
      ),
      above: from?.run && from.call ? { run: from.run, call: from.call } : undefined,
    });
    if (there) continue;
    // In a minute we try again, for an hour.
    pause = now.getTime() + 60_000;
    const left = over.slice(i).map((one) => one.id);
    await db.update(runs).set({ traced: false }).where(inArray(runs.id, left));
    return;
  }
}
