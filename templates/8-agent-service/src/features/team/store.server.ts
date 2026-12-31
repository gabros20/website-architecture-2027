import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { stepId } from "../../client.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import type { Agent } from "../agents/read.server.ts";
import type { Status } from "../chat/part.ts";
import type { Seen } from "../runs/policy.ts";
import { ask, readEntries } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { shortened, type Asker } from "../chat/tool.server.ts";
import { lastWords } from "../chat/view.ts";
import { answerCall, seenBy, STEP, stop } from "../runs/store.server.ts";
import { operations } from "../runs/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { isFlow, isLast, tasks } from "../tasks/tables.server.ts";

/** The most helpers one task may have, those of its helpers included. Helpers that ask at the same moment can each get the
 * last place, so it can be a few more. What holds exactly is the money, and that ends most of them earlier. */
export const HELPERS = 50;
const active: Status[] = ["working", "waiting", "away"];

/** The same call always starts the same task, however often a server dies in the middle. */
export async function startHelper({ db, userId, threadId, key }: Asker, agent: Agent, text: string) {
  const id = await stepId(key);
  await db.transaction(async (tx) => {
    // Locked, so a stop comes before or after this and never in between. After it nobody new begins.
    const [run] = await tx
      .select({ stop: runs.stop })
      .from(runs)
      .where(and(eq(runs.threadId, threadId), inArray(runs.status, active)))
      .for("update");
    if (!run || run.stop) return;
    const [above] = await tx
      .select({ group: tasks.group, model: threads.model })
      .from(tasks)
      .innerJoin(threads, eq(threads.id, tasks.id))
      .where(eq(tasks.id, threadId));
    const { name, version, tools, steps, instructions, dollars } = agent;
    const model = agent.model ?? above!.model;
    const got = await ask(tx, userId, { id, threadId: id, text, model, instructions, zone: "UTC", by: "model" });
    if (typeof got === "string") throw new Error(`The task ${id} of a helper belongs to something else`);
    if (got.again) return;
    // Its task can carry what the one above has read. So it starts with what that one has seen.
    const seen = await seenBy(tx, threadId);
    await tx
      .update(threads)
      .set({ helper: name, from: threadId, ...seen })
      .where(eq(threads.id, id));
    const most = Math.round(dollars * DOLLAR);
    const asked = createHash("sha256").update(text).digest("hex");
    const own = { id, owner: userId, agent: name, version, tools, steps, most, asked };
    await tx.insert(tasks).values({ ...own, group: above!.group, parent: threadId, call: key });
  });
}

/** Everybody below a task. */
export async function helpersOf(db: Db, id: string): Promise<string[]> {
  const all: string[] = [];
  for (let level = [id]; level.length;) {
    const rows = await db.select({ id: tasks.id }).from(tasks).where(inArray(tasks.parent, level));
    level = rows.map((row) => row.id);
    all.push(...level);
  }
  return all;
}

/** Whether a call may start one more. One that it has started already isn't new: a server died in between. */
export async function mayStart({ db, threadId, key }: Asker) {
  const [known] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(eq(tasks.id, await stepId(key)));
  return !!known || (await countAll(db, threadId)) < HELPERS;
}

/** Everybody who works for the same task at the very top. Or below a flow: how many that asks is decided by its code. */
export async function countAll(db: Db, id: string) {
  let top = id;
  for (let up: string | null = id; up;) {
    top = up;
    const [task] = await db.select({ parent: tasks.parent }).from(tasks).where(eq(tasks.id, up));
    up = task?.parent ?? null;
    if (!up) break;
    const [above] = await db.select({ steps: tasks.steps }).from(tasks).where(eq(tasks.id, up));
    if (above && isFlow(above)) break;
  }
  return (await helpersOf(db, top)).length;
}

export async function stopHelpers(db: Db, owner: string, id: string) {
  // A helper can start one of its own until it hears of the stop, so this looks again until there is nobody new.
  for (;;) {
    const below = await helpersOf(db, id);
    if (!below.length) return;
    const going = await db
      .select({ id: runs.id })
      .from(runs)
      .where(and(inArray(runs.threadId, below), inArray(runs.status, active), eq(runs.stop, false)));
    if (!going.length) return;
    for (const run of going) await stop(db, owner, run.id);
  }
}

export interface Back {
  status: Status;
  why: string | null;
  said: string;
  seen: Seen;
}

/** The end of a helper for whoever waits for it: words for a model, everything there is for a program. */
export async function bring(tx: Tx, call: string, { status, why, said, seen }: Back) {
  const run = call.slice(0, 36);
  if (call.startsWith(STEP, 37))
    return answerCall(tx, run, call, { text: JSON.stringify({ status, why, said }), seen, status: "ready" });
  const words = shortened(said);
  const text =
    status === "done"
      ? words
      : `It ended early: ${why ? `${status}, ${why}` : status}. The last thing it said: ${words || "nothing"}`;
  return answerCall(tx, run, call, { text, seen });
}

/** Brings the results of helpers to the tasks that wait for them. What it needs to know is in the tables, so it does no
 * harm to call it once more, and it does not matter how a helper ended, or whether its server is still there. */
export async function comeBack(db: Db) {
  const waits = db
    .select({
      key: sql<string>`${operations.runId}::text || ':' || ${operations.callId}`.as("key"),
    })
    .from(operations)
    .innerJoin(runs, eq(runs.id, operations.runId))
    .where(and(inArray(runs.status, active), eq(operations.status, "away")))
    .as("waits");
  const back = await db
    .select({ id: tasks.id, key: waits.key, status: runs.status, why: runs.why, seq: runs.seq })
    .from(waits)
    .innerJoin(tasks, eq(tasks.call, waits.key))
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .where(notInArray(runs.status, active));
  for (const { id, key, status, why, seq } of back) {
    const said = lastWords(await readEntries(db, id, seq));
    await db.transaction(async (tx) => bring(tx, key, { status, why, said, seen: await seenBy(tx, id) }));
  }
}
