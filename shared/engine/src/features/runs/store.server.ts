import type { ModelMessage, ToolCallPart } from "ai";
import { and, asc, eq, getTableColumns, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { resultOf } from "../chat/calls.ts";
import type { Seen } from "./policy.ts";
import type { Part, Status } from "../chat/part.ts";
import { append } from "../chat/store.server.ts";
import { pieces, runs, threads } from "../chat/tables.server.ts";
import { inbox, operations, rules } from "./tables.server.ts";

export type Run = typeof runs.$inferSelect;
export type Operation = typeof operations.$inferSelect;

/** For so many seconds a run belongs to a server, from its last sign of life. */
export const SECONDS = 30;
/** Left behind so often without a finished step: something in it kills the server. */
const CRASHES = 3;
/** The numbers of the pieces go on from one server to the next, with room for this many each. */
const PIECES = 1_000_000;
/** Days that a question to a person stays open. */
const DAYS = 7;

const free = or(isNull(runs.until), lt(runs.until, sql`now()`));
const ahead = (seconds: number) => sql`now() + interval '1 second' * ${seconds}`;

/** Another server has the run now, or it is over. Whoever meets this stops at once and writes nothing more. */
export class Lost extends Error {}

/** Takes a run that belongs to nobody. Undefined when somebody has it, or there is nothing left to do. */
export async function claim(db: Db, id: string): Promise<Run | undefined> {
  return db.transaction(async (tx) => {
    const [run] = await tx
      .update(runs)
      .set({
        lease: sql`${runs.lease} + 1`,
        crashes: sql`${runs.crashes} + case when ${runs.until} is null then 0 else 1 end`,
        until: ahead(SECONDS),
      })
      .where(and(eq(runs.id, id), eq(runs.status, "working"), free))
      .returning();
    if (!run) return undefined;
    // The first piece of the new turn has everything so far.
    if (run.lease > 1) await tx.delete(pieces).where(eq(pieces.runId, id));
    if (run.crashes <= CRASHES) return run;
    await tx.update(runs).set({ status: "interrupted", until: null, endedAt: new Date() }).where(eq(runs.id, id));
    return undefined;
  });
}

/** Runs that wait for a server, the ones that wait longest first. */
export const toDo = async (db: Db, most = 5) =>
  (
    await db
      .select({ id: runs.id })
      .from(runs)
      .where(and(eq(runs.status, "working"), free))
      .orderBy(sql`${runs.until} nulls first`, asc(runs.createdAt))
      .limit(most)
  ).map((run) => run.id);

/** Every change of a run goes through here: it is locked, and still ours. The number of the lease says so. */
export const mine = <T>(db: Db, run: Run, work: (tx: Db) => Promise<T>) =>
  db.transaction(async (tx) => {
    if (!(await isMine(tx, run))) throw new Lost();
    return work(tx);
  });

/** Locks a run and says whether it is still ours. */
export async function isMine(tx: Db, run: Run) {
  const [row] = await tx.select({ id: runs.id }).from(runs).where(ours(run)).for("update");
  return !!row;
}

const ours = (run: Run) => and(eq(runs.id, run.id), eq(runs.lease, run.lease), eq(runs.status, "working"));

/** Saves the next piece of the answer and keeps the run for another while. One statement, because this happens a few
 * times a second for every answer. Says whether to go on: nobody pressed stop. */
export async function savePiece(db: Db, run: Run, seq: number, parts: Part[]) {
  const kept = db.$with("kept").as(
    db
      .update(runs)
      .set({ until: ahead(SECONDS) })
      .where(ours(run))
      .returning({ id: runs.id, stop: runs.stop }),
  );
  const put = sql`insert into ${pieces} (run_id, seq, parts) select id, ${run.lease * PIECES + seq}::integer, ${JSON.stringify(parts)}::json from kept returning 1`;
  const saved = db.$with("saved", { one: sql<number>`1`.as("one") }).as(put);
  const [now] = await (parts.length ? db.with(kept, saved) : db.with(kept)).select({ stop: kept.stop }).from(kept);
  if (!now) throw new Lost();
  return !now.stop;
}

/** Whether to go on, when there is nothing to save. */
export async function stillOn(db: Db, run: Run) {
  const [now] = await db.select({ stop: runs.stop }).from(runs).where(ours(run));
  if (!now) throw new Lost();
  return !now.stop;
}

/** Writes down a call of the model. The run has come one step further. */
export async function stepped(tx: Db, run: Run, messages: ModelMessage[]) {
  await append(tx, run.threadId, messages);
  await tx
    .update(runs)
    .set({ steps: sql`${runs.steps} + 1`, crashes: 0 })
    .where(eq(runs.id, run.id));
}

export interface Given {
  tool: string;
  result: string;
}

/** What the model should know before it answers, as if it had looked it up: calls of tools with their results, and both
 * are ours. They count as private. */
export async function give(tx: Db, run: Run, given: Given[]) {
  if (!given.length) return [];
  const calls = given.map(({ tool }) => ({
    type: "tool-call" as const,
    toolCallId: `given-${crypto.randomUUID()}`,
    toolName: tool,
    input: {},
  }));
  await append(tx, run.threadId, [
    { role: "assistant", content: calls },
    { role: "tool", content: calls.map((call, i) => resultOf(call, true, given[i]!.result)) },
  ]);
  await tx.update(threads).set({ private: true }).where(eq(threads.id, run.threadId));
  const rows = calls.map(({ toolCallId, toolName }, i) => ({
    runId: run.id,
    callId: toolCallId,
    tool: toolName,
    input: {},
    status: "done" as const,
    result: given[i]!.result,
    expiresAt: expiry(),
  }));
  return tx.insert(operations).values(rows).returning();
}

/** Nearly always there are none, and looking takes no lock. */
export const hasWords = async (db: Db, run: Run) =>
  (await db.select({ id: inbox.id }).from(inbox).where(eq(inbox.runId, run.id)).limit(1)).length > 0;

/** Puts what the person wrote in between into the conversation. */
export async function takeWords(tx: Db, run: Run) {
  const words = await tx.delete(inbox).where(eq(inbox.runId, run.id)).returning();
  const said = words.toSorted((a, b) => a.id - b.id).map((w) => w.text);
  await append(
    tx,
    run.threadId,
    said.map((text) => ({ role: "user", content: [{ type: "text", text }] })),
  );
  return said;
}

/** The number of the last piece, which says how a run stands that nobody works on. */
const lastSeq = (run: { lease: number }) => (run.lease + 1) * PIECES - 1;

/** It stands otherwise now, so whoever starts to listen has to hear that instead. */
const correctEnd = (tx: Db, run: { id: string; lease: number }, status: Status) =>
  tx
    .update(pieces)
    .set({ parts: [{ type: "end", status }] })
    .where(and(eq(pieces.runId, run.id), eq(pieces.seq, lastSeq(run))));

/** Nobody works on the run any more: it is over, or waits. Who listens hears it as the last piece of this turn. */
async function close(tx: Db, run: Run, status: Status, until?: string) {
  const end: Part = { type: "end", status, ...(until && { until }) };
  await tx.insert(pieces).values({ runId: run.id, seq: lastSeq(run), parts: [end] });
  const endedAt = status === "waiting" || status === "away" ? null : new Date();
  await tx.update(runs).set({ status, until: null, endedAt }).where(eq(runs.id, run.id));
}

/** Ends a run. Not when the person has just written something more: then it says what, and the run goes on. */
export const finish = (db: Db, run: Run, status: Status, until?: string) =>
  mine(db, run, async (tx) => {
    const said = status === "done" ? await takeWords(tx, run) : [];
    if (!said.length) await close(tx, run, status, until);
    return said;
  });

/** Gives a run back, for the next server that looks. */
export const release = (db: Db, run: Run) =>
  mine(db, run, (tx) => tx.update(runs).set({ until: null }).where(eq(runs.id, run.id)));

export const readOperations = (db: Db, runIds: string[]) =>
  db.select().from(operations).where(inArray(operations.runId, runIds)).orderBy(asc(operations.createdAt));

export const expiry = () => new Date(Date.now() + DAYS * 86_400_000);

export async function rulesOf(db: Db, userId: string) {
  const rows = await db.select({ tool: rules.tool }).from(rules).where(eq(rules.userId, userId));
  return new Set(rows.map((r) => r.tool));
}

export const seenBy = async (tx: Db, threadId: string) => {
  const [thread] = await tx
    .select({ strangers: threads.strangers, private: threads.private })
    .from(threads)
    .where(eq(threads.id, threadId));
  return thread!;
};

/**
 * After the tools: their results become part of the conversation, all together. When one of them is still open, the run
 * waits for it instead, and this says for whom. One change: a yes that comes in between would find nobody waiting.
 */
export const writeResults = (db: Db, run: Run, calls: ToolCallPart[]) =>
  mine(db, run, async (tx) => {
    const rows = await readOperations(tx, [run.id]);
    const found = calls.map((call) => rows.find((r) => r.callId === call.toolCallId)!);
    const status = openIn(found);
    if (status !== "working") {
      await close(tx, run, status);
      return status;
    }
    const content = calls.map((call, i) => resultOf(call, found[i]!.status === "done", found[i]!.result ?? ""));
    await append(tx, run.threadId, [{ role: "tool", content }]);
    return undefined;
  });

/** Changes one call of a run that is still ours, in one statement: it locks the run like `mine`. */
export async function mark(db: Db, run: Run, callId: string, change: Partial<typeof operations.$inferInsert>) {
  const kept = db.$with("kept").as(db.select({ id: runs.id }).from(runs).where(ours(run)).for("update"));
  const [op] = await db
    .with(kept)
    .update(operations)
    .set(change)
    .from(kept)
    .where(and(eq(operations.runId, kept.id), eq(operations.callId, callId)))
    .returning(getTableColumns(operations));
  if (!op) throw new Lost();
  return op;
}

/** What a run with these calls waits for. A question to a person comes first: only they can see it. */
const openIn = (all: Operation[]) =>
  all.some((op) => op.status === "asked")
    ? ("waiting" as const)
    : all.some((op) => op.status === "away")
      ? ("away" as const)
      : ("working" as const);

/** Something it waited for has come. When that was the last thing, the run can go on. Says whether it can. */
async function resume(tx: Db, run: Run) {
  if (run.status !== "waiting" && run.status !== "away") return false;
  const status = openIn(await readOperations(tx, [run.id]));
  if (status === "working") await tx.delete(pieces).where(eq(pieces.runId, run.id));
  else await correctEnd(tx, run, status);
  await tx.update(runs).set({ status, until: null }).where(eq(runs.id, run.id));
  return status !== "waiting";
}

/** The result of a call that was open: see `Later` in tool.server.ts. `seen` is what the one who worked on it has read,
 * and from now on this conversation counts as having read it too. */
export async function answerCall(tx: Db, runId: string, key: string, { text, seen }: { text: string; seen: Seen }) {
  const [run] = await tx.select().from(runs).where(eq(runs.id, runId)).for("update");
  const [op] = await tx
    .update(operations)
    .set({ status: "done", result: text, endedAt: new Date() })
    .where(
      and(
        eq(operations.runId, runId),
        eq(operations.callId, key.slice(runId.length + 1)),
        eq(operations.status, "away"),
      ),
    )
    .returning();
  if (!op) return;
  const before = await seenBy(tx, run!.threadId);
  const now = { strangers: before.strangers || seen.strangers, private: before.private || seen.private };
  await tx.update(threads).set(now).where(eq(threads.id, run!.threadId));
  await resume(tx, run!);
}

const NO = "The person said no. Don't try the same thing another way. Ask what they want instead, if that helps.";
const GONE = "This did not happen. The person stopped it, or wrote something else instead.";
const LATE = "Nobody answered in time, so this did not happen.";

export interface Decision {
  run: string;
  call: string;
  yes: boolean;
  /** Never ask about this tool again. */
  always?: boolean | undefined;
}

/** The yes or no of a person, once, for one exact call. True when nothing else is open and the run can go on. */
export const decide = (db: Db, userId: string, { run, call, yes, always }: Decision) =>
  db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(runs)
      .where(and(eq(runs.id, run), eq(runs.userId, userId), inArray(runs.status, ["working", "waiting", "away"])))
      .for("update");
    if (!row) throw new Expected("decided");
    const [op] = await tx
      .update(operations)
      .set(
        yes
          ? {
              status: sql`case when ${operations.expiresAt} > now() then 'ready' else 'refused' end`,
              result: sql`case when ${operations.expiresAt} > now() then null else ${LATE} end`,
              decidedAt: new Date(),
            }
          : { status: "refused", result: NO, decidedAt: new Date() },
      )
      .where(and(eq(operations.runId, run), eq(operations.callId, call), eq(operations.status, "asked")))
      .returning();
    if (!op) throw new Expected("decided");
    if (always && op.status === "ready") await tx.insert(rules).values({ userId, tool: op.tool }).onConflictDoNothing();
    return resume(tx, row);
  });

/** Questions that nobody answered in time. A yes is worth nothing by then, so this gives one: whatever waits goes on and
 * hears why it did not happen. */
export async function expire(db: Db) {
  const late = await db
    .select({ run: runs.id, call: operations.callId, userId: runs.userId })
    .from(runs)
    .innerJoin(operations, eq(operations.runId, runs.id))
    .where(and(eq(runs.status, "waiting"), eq(operations.status, "asked"), lt(operations.expiresAt, sql`now()`)))
    .limit(100);
  for (const { run, call, userId } of late)
    await decide(db, userId, { run, call, yes: true }).catch((error: unknown) => {
      // Somebody was faster.
      if (!(error instanceof Expected)) throw error;
    });
}

/** Words for a run that is working, or whose helpers are. False when it is over: then they are a new question. */
export const say = (db: Db, userId: string, run: string, text: string) =>
  db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: runs.id })
      .from(runs)
      .where(and(eq(runs.id, run), eq(runs.userId, userId), inArray(runs.status, ["working", "away"])))
      .for("update");
    if (row) await tx.insert(inbox).values({ runId: run, text });
    return !!row;
  });

/** Ends a run that waits, because the person said something else instead, or stopped it. Its helpers stop too: see
 * `advance` in team/plans.server.ts. */
export async function giveUp(tx: Db, threadId: string, waits: Status[] = ["waiting", "away"]) {
  const ended = await tx
    .update(runs)
    .set({ status: "stopped", until: null, endedAt: new Date() })
    .where(and(eq(runs.threadId, threadId), inArray(runs.status, waits)))
    .returning({ id: runs.id, lease: runs.lease });
  for (const run of ended) {
    await correctEnd(tx, run, "stopped");
    await tx
      .update(operations)
      .set({ status: "refused", result: GONE, decidedAt: new Date() })
      .where(and(eq(operations.runId, run.id), inArray(operations.status, ["asked", "ready", "away"])));
  }
}

/** Somebody pressed stop. A run that works hears of it within a second, one that waits is over at once. */
export const stop = (db: Db, userId: string, id: string) =>
  db.transaction(async (tx) => {
    const [run] = await tx
      .update(runs)
      .set({ stop: true })
      .where(and(eq(runs.id, id), eq(runs.userId, userId), inArray(runs.status, ["working", "waiting", "away"])))
      .returning();
    if (run && run.status !== "working") await giveUp(tx, run.threadId);
  });
