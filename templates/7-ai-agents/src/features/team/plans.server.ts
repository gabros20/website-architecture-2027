import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import { brand } from "../../lib/brand.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import type { Status } from "../chat/part.ts";
import type { Source } from "../chat/sources.ts";
import { quoted, sourcesIn } from "../chat/sources.ts";
import { ask, readEntries } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { shortened } from "../chat/tool.server.ts";
import { lastWords } from "../chat/view.ts";
import { answerCall, giveUp, readOperations, seenBy } from "../runs/store.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import type { Limit } from "../usage/store.server.ts";
import { usage, windows } from "../usage/tables.server.ts";
import { findMember, listMembers } from "./store.server.ts";
import { plans, tasks } from "./tables.server.ts";
import { helperInstructions, type Step } from "./member.ts";

export type Plan = typeof plans.$inferSelect;
type Task = typeof tasks.$inferSelect;

/** A helper has so long for its task. Waiting for a person doesn't count. */
const MINUTES = 20;
const untilOf = (now: Date) => new Date(now.getTime() + MINUTES * 60_000);
/** So much of what a helper found goes on to whoever reads it. */
const ROOM = 4_000;

/** What all helpers of one plan may cost together, besides the limits of their person. */
export const limitOf = (planId: string): Limit => ({ key: `plan:${planId}`, most: 1 * DOLLAR });

export async function planOf(db: Db, runId: string) {
  const [row] = await db.select({ planId: tasks.planId }).from(tasks).where(eq(tasks.runId, runId));
  return row?.planId;
}

interface Wish {
  userId: string;
  title: string;
  model: string;
  steps: Step[];
  /** From a conversation: which one, and the call that made it. */
  from?: { threadId: string; call: string; runId?: string };
}

/** Writes a plan down, once for each call. One that an answer waits for, or that a person wrote, begins at once. */
export const makePlan = (db: Db, { userId, title, model, steps, from }: Wish) =>
  db.transaction(async (tx) => {
    const wrong = steps.some(({ after = [] }, i) => after.some((place) => place > i));
    if (wrong) throw new Refused("`after` names the numbers of earlier tasks. The first one is 1.");
    for (const { to } of steps)
      if (to && !(await findMember(tx, userId, to))) {
        const names = (await listMembers(tx, userId)).map((m) => m.name).join(", ");
        throw new Refused(`There is no ${to} in the team. ${names ? `There are: ${names}.` : "Leave out to."}`);
      }
    const state = !from || from.runId ? ("on" as const) : ("draft" as const);
    const [plan] = await tx
      .insert(plans)
      .values({ userId, title, model, state, ...from })
      .onConflictDoNothing()
      .returning();
    if (!plan) return (await tx.select().from(plans).where(eq(plans.call, from!.call)))[0]!;
    await tx.insert(tasks).values(
      steps.map(({ title: name, task, to, after = [] }, i) => ({
        planId: plan.id,
        place: i + 1,
        title: name,
        text: task,
        member: to || null,
        after,
      })),
    );
    return plan;
  });

const active = (status: Status | null) => status === "working" || status === "waiting" || status === "away";

const readTasks = (db: Db, planIds: string[]) =>
  db
    .select({ task: tasks, status: runs.status, threadId: runs.threadId, seq: runs.seq })
    .from(tasks)
    .leftJoin(runs, eq(runs.id, tasks.runId))
    .where(inArray(tasks.planId, planIds))
    .orderBy(asc(tasks.place));

/**
 * Brings a plan as far as it gets: starts what can start, stops what takes too long, and when nothing is left to do it
 * ends the plan and tells the answer that waits for it. Everything it needs to know is in the tables, so it does no
 * harm to call it once more, and it does not matter how a helper ended, or whether its server is still there.
 */
export const advance = (db: Db, id: string, now = new Date(), wait = true) =>
  db.transaction(async (tx) => {
    // Two helpers that end at the same moment wait for each other here, so the second one sees that both are done.
    const [plan] = await tx
      .select()
      .from(plans)
      .where(eq(plans.id, id))
      .for("update", wait ? {} : { skipLocked: true });
    if (!plan || plan.state === "draft") return;
    if (plan.state === "on" && plan.runId && !(await isWaitedFor(tx, plan.runId))) await stopTasks(tx, plan);
    const all = await readTasks(tx, [id]);
    let going = false;
    for (const { task, status, threadId } of all) {
      if (status === "working" && task.until && task.until < now)
        await tx.update(runs).set({ stop: true }).where(eq(runs.id, task.runId!));
      // Its time stands still while it waits for the person.
      if (status === "waiting")
        await tx
          .update(tasks)
          .set({ until: untilOf(now) })
          .where(eq(tasks.id, task.id));
      going ||= active(status);
      if (threadId || task.left || plan.state === "over") continue;
      const before = all.filter((other) => task.after.includes(other.task.place));
      if (before.some((other) => other.status !== "done")) continue;
      await startTask(tx, plan, task, before, now);
      going = true;
    }
    if (going) return;
    await tx.update(plans).set({ state: "over" }).where(eq(plans.id, id));
    // Whoever starts the rest again gives it new money.
    await tx.delete(windows).where(eq(windows.key, limitOf(id).key));
    if (plan.runId) await answerCall(tx, plan.runId, plan.call!, await resultsOf(tx, all));
  });

/** For the clock. What somebody else is at right now can wait for its next look. */
export async function advanceAll(db: Db, now = new Date()) {
  const all = await db.select({ id: plans.id }).from(plans).where(eq(plans.state, "on"));
  for (const { id } of all) await advance(db, id, now, false);
}

/** The plan that this answer is a part of, or waits for. */
export async function advanceFor(db: Db, runId: string) {
  const all = await db
    .select({ id: plans.id })
    .from(plans)
    .leftJoin(tasks, eq(tasks.planId, plans.id))
    .where(sql`${plans.runId} = ${runId} or ${tasks.runId} = ${runId}`);
  for (const id of new Set(all.map((plan) => plan.id))) await advance(db, id);
}

async function isWaitedFor(tx: Tx, runId: string) {
  const [run] = await tx.select({ status: runs.status }).from(runs).where(eq(runs.id, runId));
  return active(run!.status);
}

type Found = Awaited<ReturnType<typeof readTasks>>[number];

async function startTask(tx: Tx, plan: Plan, task: Task, before: Found[], now: Date) {
  const member = task.member ? await findMember(tx, plan.userId, task.member) : undefined;
  const [id, threadId] = [crypto.randomUUID(), crypto.randomUUID()];
  const found = before.length ? `\n\nWhat others found before you:\n\n${(await resultsOf(tx, before)).text}` : "";
  await ask(tx, plan.userId, {
    id,
    threadId,
    text: task.text + found,
    model: member?.model ?? plan.model,
    instructions: helperInstructions(brand, member),
    by: "model",
  });
  // Its task can carry what the conversation before it had read. So it starts with what that one has seen.
  const seen = await seenIn(tx, [plan.threadId, ...before.map((other) => other.threadId)]);
  await tx
    .update(threads)
    .set({ title: task.title, helper: task.member ?? "", from: plan.threadId, ...seen })
    .where(eq(threads.id, threadId));
  await tx
    .update(tasks)
    .set({ runId: id, until: untilOf(now) })
    .where(eq(tasks.id, task.id));
}

async function seenIn(tx: Tx, threadIds: (string | null)[]) {
  const all = await Promise.all(threadIds.flatMap((id) => (id ? [seenBy(tx, id)] : [])));
  return { strangers: all.some((s) => s.strangers), private: all.some((s) => s.private) };
}

/** What helpers found, for the model that reads on. Their sources come along, so it can quote them. */
async function resultsOf(tx: Tx, all: Found[]) {
  const known = new Map<number, Source>();
  const results = [];
  for (const { task, status, threadId, seq } of all) {
    const said = threadId ? lastWords(await readEntries(tx, threadId, seq!)) : "";
    for (const op of task.runId ? await readOperations(tx, [task.runId]) : [])
      for (const source of sourcesIn(op.status === "done", op.result ?? "").sources ?? []) known.set(source.n, source);
    const answer = shortened(said, ROOM, ROOM / 4);
    results.push({ task: task.title, ended: status ?? "never started", answer });
  }
  const sources = quoted(results.map((r) => r.answer).join("\n"), known).map(({ n, ...rest }) => ({
    source: n,
    ...rest,
  }));
  const text = JSON.stringify(sources.length ? { sources, results } : { results });
  return {
    text,
    seen: await seenIn(
      tx,
      all.map((other) => other.threadId),
    ),
  };
}

/** What has not begun never will, and what works stops within a second. */
async function stopTasks(tx: Tx, { id }: Plan) {
  await tx
    .update(tasks)
    .set({ left: true })
    .where(and(eq(tasks.planId, id), sql`${tasks.runId} is null`));
  for (const { status, threadId, task } of await readTasks(tx, [id]))
    if (active(status)) {
      await tx.update(runs).set({ stop: true }).where(eq(runs.id, task.runId!));
      if (status !== "working") await giveUp(tx, threadId!);
    }
}

const mine = (userId: string, id: string) => and(eq(plans.userId, userId), eq(plans.id, id));

const change = (db: Db, userId: string, id: string, work: (tx: Tx, plan: Plan) => Promise<unknown>) =>
  db.transaction(async (tx) => {
    const [plan] = await tx.select().from(plans).where(mine(userId, id)).for("update");
    if (!plan) throw new Expected("planGone");
    await work(tx, plan);
  });

/** The conversations of helpers, and with them their runs. */
async function deleteThreads(tx: Tx, all: Found[]) {
  const ids = all.flatMap(({ threadId }) => threadId ?? []);
  if (ids.length) await tx.delete(threads).where(inArray(threads.id, ids));
}

/** Starts a proposal, or tries again what did not get done. */
export const startPlan = (db: Db, userId: string, id: string) =>
  change(db, userId, id, async (tx, plan) => {
    // An answer already went on with what it got.
    if (plan.runId || plan.state === "on") return;
    const failed = (await readTasks(tx, [id])).filter((t) => t.status !== "done");
    const ids = failed.map(({ task }) => task.id);
    if (ids.length) await tx.update(tasks).set({ left: false, until: null }).where(inArray(tasks.id, ids));
    await deleteThreads(tx, failed);
    await tx.update(plans).set({ state: "on" }).where(eq(plans.id, id));
  });

export const stopPlan = (db: Db, userId: string, id: string) => change(db, userId, id, stopTasks);

/** Deletes a plan with the conversations of its helpers. */
export const deletePlan = (db: Db, userId: string, id: string) =>
  change(db, userId, id, async (tx) => {
    const used = await readTasks(tx, [id]);
    await tx.delete(plans).where(eq(plans.id, id));
    await deleteThreads(tx, used);
  });

/** Plans with their tasks for the page: how each one stands, what it said and what all of them cost. */
async function view(db: Db, found: Plan[]) {
  if (!found.length) return [];
  const all = await readTasks(
    db,
    found.map((plan) => plan.id),
  );
  const ran = all.flatMap(({ task }) => task.runId ?? []);
  const costs = ran.length
    ? await db
        .select({ runId: usage.about, cost: sql<number>`sum(${usage.cost})`.mapWith(Number) })
        .from(usage)
        .where(inArray(usage.about, ran))
        .groupBy(usage.about)
    : [];
  return Promise.all(
    found.map(async ({ id, title, state, threadId }) => ({
      id,
      title,
      state,
      threadId,
      cost: all.reduce((sum, { task }) => {
        const own = task.planId === id && costs.find((c) => c.runId === task.runId);
        return own ? sum + own.cost : sum;
      }, 0),
      tasks: await Promise.all(
        all
          .filter(({ task }) => task.planId === id)
          .map(async ({ task, status, threadId: own, seq }) => ({
            place: task.place,
            title: task.title,
            text: task.text,
            member: task.member,
            after: task.after,
            status,
            threadId: own,
            answer: own && !active(status) ? lastWords(await readEntries(db, own, seq!)).slice(0, ROOM) : "",
          })),
      ),
    })),
  );
}

export type Shown = Awaited<ReturnType<typeof view>>[number];

/** The plans of a person. Those of an answer are shown there. */
export const listPlans = async (db: Db, userId: string) =>
  view(
    db,
    await db
      .select()
      .from(plans)
      .where(and(eq(plans.userId, userId), sql`${plans.runId} is null`))
      .orderBy(desc(plans.createdAt), plans.id)
      .limit(30),
  );

/** The helpers of one call. */
export const readPlan = async (db: Db, userId: string, call: string) =>
  (
    await view(
      db,
      await db
        .select()
        .from(plans)
        .where(and(eq(plans.userId, userId), eq(plans.call, call))),
    )
  )[0];
