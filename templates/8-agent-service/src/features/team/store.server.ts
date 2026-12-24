import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { stepId } from "../../client.ts";
import type { Db } from "../../server/db.server.ts";
import type { Agent } from "../agents/read.server.ts";
import type { Status } from "../chat/part.ts";
import { ask, readEntries } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import type { Asker } from "../chat/tool.server.ts";
import { lastWords } from "../chat/view.ts";
import { answerCall, seenBy, stop } from "../runs/store.server.ts";
import { operations } from "../runs/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { isLast, tasks } from "../tasks/tables.server.ts";

/** The most helpers one task may ever have, those of its helpers included. Its money ends most of them earlier. */
export const HELPERS = 50;
/** As much as the result of any other tool. */
const ROOM = 20_000;
const active: Status[] = ["working", "waiting", "away"];

/** The same call always starts the same task, however often a server dies in the middle. */
export async function startHelper({ db, userId, threadId, key }: Asker, agent: Agent, text: string) {
  const id = await stepId(key);
  await db.transaction(async (tx) => {
    const [above] = await tx
      .select({ group: tasks.group, model: threads.model })
      .from(tasks)
      .innerJoin(threads, eq(threads.id, tasks.id))
      .where(eq(tasks.id, threadId));
    const { name, version, tools, steps, instructions, dollars } = agent;
    const model = agent.model ?? above!.model;
    const got = await ask(tx, userId, { id, threadId: id, text, model, instructions, zone: "UTC" });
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

export async function stopHelpers(db: Db, owner: string, id: string) {
  const below = await helpersOf(db, id);
  if (!below.length) return;
  const going = await db
    .select({ id: runs.id })
    .from(runs)
    .where(and(inArray(runs.threadId, below), inArray(runs.status, active)));
  for (const run of going) await stop(db, owner, run.id);
}

/** Brings the results of helpers to the tasks that wait for them. What it needs to know is in the tables, so it does no
 * harm to call it once more, and it does not matter how a helper ended, or whether its server is still there. */
export async function comeBack(db: Db) {
  const waits = db
    .select({
      key: sql<string>`${operations.runId}::text || ':' || ${operations.callId}`.as("key"),
      run: operations.runId,
    })
    .from(operations)
    .innerJoin(runs, eq(runs.id, operations.runId))
    .where(and(inArray(runs.status, active), eq(operations.status, "away")))
    .as("waits");
  const back = await db
    .select({ id: tasks.id, key: waits.key, run: waits.run, status: runs.status, seq: runs.seq })
    .from(waits)
    .innerJoin(tasks, eq(tasks.call, waits.key))
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .where(notInArray(runs.status, active));
  for (const { id, key, run, status, seq } of back) {
    const said = lastWords(await readEntries(db, id, seq));
    const words = said.length > ROOM ? `${said.slice(0, ROOM)}\n[Cut here.]` : said;
    const text = status === "done" ? words : `It ended early: ${status}. The last thing it said: ${words || "nothing"}`;
    await db.transaction(async (tx) => answerCall(tx, run, key, { text, seen: await seenBy(tx, id) }));
  }
}
