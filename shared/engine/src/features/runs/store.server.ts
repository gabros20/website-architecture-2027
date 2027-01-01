import type { ModelMessage, ToolCallPart } from "ai";
import { and, asc, eq, getTableColumns, gt, inArray, isNull, lt, not, or, sql, type SQL } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { resultOf } from "../chat/calls.ts";
import { RULE_DAYS, type Seen } from "./policy.ts";
import { portable } from "../chat/ids.ts";
import { addPart, type By, type Part, type Status } from "../chat/part.ts";
import { append } from "../chat/store.server.ts";
import { asksEach } from "../chat/view.ts";
import { storable } from "../../lib/storable.ts";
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
    console.error(`Run ${id} ends: ${run.crashes} servers in a row didn't survive its next step`);
    await tx
      .update(runs)
      .set({ status: "interrupted", why: "crashes", until: null, endedAt: new Date() })
      .where(eq(runs.id, id));
    return undefined;
  });
}

/** Runs that wait for a server. First the oldest of everybody, then everybody's second: somebody with a thousand tasks
 * doesn't make the others wait for all of them. */
export const toDo = async (db: Db, most = 5, which?: SQL) =>
  (
    await db
      .select({ id: runs.id })
      .from(runs)
      .where(and(eq(runs.status, "working"), free, which))
      .orderBy(
        sql`row_number() over (partition by ${runs.userId} order by ${runs.until} nulls first, ${runs.createdAt})`,
        asc(runs.createdAt),
      )
      .limit(most)
  ).map((run) => run.id);

/** Every change of a run goes through here: it is locked, and still ours. The number of the lease says so. */
export const mine = <T>(db: Db, run: Run, work: (tx: Tx) => Promise<T>) =>
  db.transaction(async (tx) => {
    if (!(await isMine(tx, run))) throw new Lost();
    return work(tx);
  });

/** Locks a run and says whether it is still ours. */
export async function isMine(tx: Tx, run: Run) {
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
export async function stepped(tx: Tx, run: Run, messages: ModelMessage[]) {
  await append(tx, run.threadId, messages);
  await tx
    .update(runs)
    .set({ steps: sql`${runs.steps} + 1`, crashes: 0, tries: 0 })
    .where(eq(runs.id, run.id));
}

/** A call of the model went wrong, and there will be another. The next server has to know how many there were, or it
 * begins to count anew and pays for ever. */
export const stumbled = (tx: Tx, run: Run, tries: number) => tx.update(runs).set({ tries }).where(eq(runs.id, run.id));

/** The ids of all calls of a conversation. */
export const callsOf = async (db: Db, threadId: string) => {
  const its = db.select({ id: runs.id }).from(runs).where(eq(runs.threadId, threadId));
  return (await db.select({ id: operations.callId }).from(operations).where(inArray(operations.runId, its))).map(
    (op) => op.id,
  );
};

/** Whether this is the row of a call. Its id can look otherwise by now: another model may not take every sign. */
export const isFor = (op: Operation, call: ToolCallPart) => portable(op.callId) === portable(call.toolCallId);

export interface Given {
  tool: string;
  result: string;
}

/** What the model should know before it answers, as if it had looked it up: calls of tools with their results, and both
 * are ours. They count as private. */
export async function give(tx: Tx, run: Run, given: Given[]) {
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
export async function takeWords(tx: Tx, run: { id: string; threadId: string }) {
  const words = await tx.delete(inbox).where(eq(inbox.runId, run.id)).returning();
  const said = words.toSorted((a, b) => a.id - b.id);
  for (const { text, by } of said)
    await append(tx, run.threadId, [{ role: "user", content: [{ type: "text", text }] }], by ?? undefined);
  return said.map(({ text }) => text);
}

/** The number of the last piece, which says how a run stands that nobody works on. */
const lastSeq = (run: { lease: number }) => (run.lease + 1) * PIECES - 1;

/** It stands otherwise now, so whoever starts to listen has to hear that instead. */
const correctEnd = (tx: Tx, run: { id: string; lease: number }, status: Status) =>
  tx
    .update(pieces)
    .set({ parts: [{ type: "end", status }] })
    .where(and(eq(pieces.runId, run.id), eq(pieces.seq, lastSeq(run))));

interface Ending {
  /** When it can go on. */
  until?: string | undefined;
  why?: string | undefined;
}

/** Nobody works on the run any more: it is over, or waits. Who listens hears it as the last piece of this turn. */
export async function close(tx: Tx, run: Run, status: Status, { until, why }: Ending = {}) {
  const end: Part = { type: "end", status, ...(until && { until }) };
  await tx.insert(pieces).values({ runId: run.id, seq: lastSeq(run), parts: [end] });
  const endedAt = status === "waiting" || status === "away" ? null : new Date();
  await tx.update(runs).set({ status, why, until: null, endedAt }).where(eq(runs.id, run.id));
}

/** Ends a run. Not when the person has just written something more: then it says what, and the run goes on. */
export const finish = (db: Db, run: Run, status: Status, ending: Ending = {}) =>
  mine(db, run, async (tx) => {
    const said = status === "done" ? await takeWords(tx, run) : [];
    if (status === "stopped") await refuseOpen(tx, run.id);
    if (!said.length) await close(tx, run, status, ending);
    return said;
  });

/** Gives a run back, for the next server that looks. */
export const release = (db: Db, run: Run) =>
  mine(db, run, (tx) => tx.update(runs).set({ until: null }).where(eq(runs.id, run.id)));

export const readOperations = (db: Db, runIds: string[]) =>
  db.select().from(operations).where(inArray(operations.runId, runIds)).orderBy(asc(operations.createdAt));

export const expiry = () => new Date(Date.now() + DAYS * 86_400_000);

const holds = (userId: string) =>
  and(eq(rules.userId, userId), gt(rules.createdAt, sql`now() - interval '1 day' * ${RULE_DAYS}`));

/** The tools that run without a question, each with the shape that the person saw. */
export async function rulesOf(db: Db, userId: string) {
  const rows = await db.select({ tool: rules.tool, shape: rules.shape }).from(rules).where(holds(userId));
  return new Map(rows.map((r) => [r.tool, r.shape]));
}

/** What a person has allowed for a while, for them to read and take back. */
export async function listRules(db: Db, userId: string) {
  const rows = await db.select().from(rules).where(holds(userId)).orderBy(asc(rules.tool));
  return rows.map(({ tool, shape, createdAt }) => ({
    tool,
    shape,
    until: new Date(+createdAt + RULE_DAYS * 86_400_000),
  }));
}

export const dropRule = (db: Db, userId: string, tool: string) =>
  db.delete(rules).where(and(eq(rules.userId, userId), eq(rules.tool, tool)));

export const seenBy = async (db: Db, threadId: string) => {
  const [thread] = await db
    .select({ strangers: threads.strangers, private: threads.private })
    .from(threads)
    .where(eq(threads.id, threadId));
  return thread!;
};

/** The same call with the same result so often: another time won't help either. */
const SAME = 3;
const AGAIN =
  "\n\n[You have done exactly this several times, and it always gave the same. Do something else, or say what you have.]";
const ENDS = (left: number) =>
  `\n\n[You can answer ${left} more ${left === 1 ? "time" : "times"}, the last time without tools. Finish what matters most, and say what is still open.]`;

/** The result as the model reads it, with what else it should know by now. */
function told(op: Operation, all: Operation[]) {
  const text = op.result ?? "";
  const key = JSON.stringify(op.input);
  const same = all.filter((o) => o.tool === op.tool && o.result === op.result && JSON.stringify(o.input) === key);
  return same.length >= SAME ? text + AGAIN : text;
}

/**
 * After the tools: their results become part of the conversation, all together. When one of them is still open, the run
 * waits for it instead, and this says for whom. One change: a yes that comes in between would find nobody waiting. Nor
 * would somebody who pressed stop a moment ago.
 */
export const writeResults = (db: Db, run: Run, calls: ToolCallPart[], left?: number) =>
  mine(db, run, async (tx) => {
    const rows = await readOperations(tx, [run.id]);
    const found = calls.map((call) => rows.find((r) => isFor(r, call))!);
    const status = openIn(found);
    if (status !== "working") {
      const [now] = await tx.select({ stop: runs.stop }).from(runs).where(eq(runs.id, run.id));
      if (now!.stop) return "stopped" as const;
      await close(tx, run, status);
      return status;
    }
    const content = calls.map((call, i) => {
      const end = left !== undefined && i === calls.length - 1 ? ENDS(left) : "";
      return resultOf(call, found[i]!.status === "done", told(found[i]!, rows) + end);
    });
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
export const openIn = (all: Operation[]) =>
  all.some((op) => op.status === "asked")
    ? ("waiting" as const)
    : all.some((op) => op.status === "away")
      ? ("away" as const)
      : ("working" as const);

/** Calls that a program made and no model. A program knows itself what else it waits for, so it goes on with each. */
export const STEP = "step:";

/** Something it waited for has come. When that was the last thing, the run can go on. Says whether it can. */
async function resume(tx: Tx, run: Run) {
  if (run.status !== "waiting" && run.status !== "away") return false;
  const all = await readOperations(tx, [run.id]);
  const status = all.some((op) => op.callId.startsWith(STEP)) ? "working" : openIn(all);
  if (status === "working") await tx.delete(pieces).where(eq(pieces.runId, run.id));
  else await correctEnd(tx, run, status);
  await tx.update(runs).set({ status, until: null }).where(eq(runs.id, run.id));
  return status !== "waiting";
}

/** The result of a call that was open: see `Later` in tool.server.ts. `seen` is what the one who worked on it has read,
 * and from now on this conversation counts as having read it too. */
export async function answerCall(
  tx: Tx,
  runId: string,
  key: string,
  { text, seen, status = "done" }: { text: string; seen: Seen; status?: "done" | "ready" },
) {
  const [run] = await tx.select().from(runs).where(eq(runs.id, runId)).for("update");
  const [op] = await tx
    .update(operations)
    .set({ status, result: storable(text), endedAt: new Date() })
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

/** Hours after which nobody listens to an answer from its first word any more. */
const FOLD = 1;

/**
 * Every few words of an answer are a row, for whoever listens. Once it is over they become one. Who comes later gets
 * everything at once and still hears the end, so the number of rows doesn't grow with every word ever said. Only the
 * last day counts, so it doesn't look through everything again each time.
 */
export async function fold(db: Db): Promise<number> {
  const most = 50;
  const old = await db
    .select({ id: runs.id, last: sql<number>`max(${pieces.seq})::integer` })
    .from(runs)
    .innerJoin(pieces, eq(pieces.runId, runs.id))
    .where(
      and(
        lt(runs.endedAt, sql`now() - interval '1 hour' * ${FOLD}`),
        gt(runs.endedAt, sql`now() - interval '1 hour' * ${FOLD + 24}`),
      ),
    )
    .groupBy(runs.id)
    .having(sql`count(*) > 2`)
    .limit(most);
  for (const { id, last } of old)
    await db.transaction(async (tx) => {
      const before = and(eq(pieces.runId, id), lt(pieces.seq, last));
      const gone = await tx.delete(pieces).where(before).returning({ seq: pieces.seq, parts: pieces.parts });
      const parts: Part[] = [];
      // An end in the middle was only a pause: it waited for a person or for its helpers.
      for (const row of gone.toSorted((a, b) => a.seq - b.seq))
        for (const part of row.parts) if (part.type !== "end") addPart(parts, part);
      if (gone.length) await tx.insert(pieces).values({ runId: id, seq: last - 1, parts: [{ type: "all", parts }] });
    });
  return old.length < most ? old.length : most + (await fold(db));
}

const NO = "The person said no. Don't try the same thing another way. Ask what they want instead, if that helps.";
const GONE = "This did not happen. The person stopped it, or wrote something else instead.";
/** Nobody knows whether it happened. */
export const UNKNOWN =
  "The server stopped while this was running, so it may or may not have happened. Don't do it again. Find out, or tell the person.";
export const LATE = "Nobody answered in time, so this did not happen.";

export interface Decision {
  run: string;
  call: string;
  yes: boolean;
  /** Don't ask about this tool for a while. */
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
    // "Don't ask again" means nothing for a tool that asks each time, also when it becomes another one later.
    if (always && op.status === "ready" && !asksEach(op.shape))
      await tx
        .insert(rules)
        .values({ userId, tool: op.tool, shape: op.shape })
        .onConflictDoUpdate({ target: [rules.userId, rules.tool], set: { shape: op.shape, createdAt: new Date() } });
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
export const say = (db: Db, userId: string, run: string, text: string, by?: By) =>
  db.transaction(async (tx) => {
    const [row] = await tx
      .select({ threadId: runs.threadId })
      .from(runs)
      // One that is about to stop reads nothing any more.
      .where(and(eq(runs.id, run), eq(runs.userId, userId), inArray(runs.status, ["working", "away"]), not(runs.stop)))
      .for("update");
    if (row) await tx.insert(inbox).values({ runId: run, text: storable(text), by });
    if (row && by === "stranger") await tx.update(threads).set({ strangers: true }).where(eq(threads.id, row.threadId));
    return !!row;
  });

/** Ends a run that waits, because the person said something else instead, or stopped it. Its helpers stop too: see
 * `advance` in team/plans.server.ts. */
export async function giveUp(tx: Tx, threadId: string, waits: Status[] = ["waiting", "away"]) {
  const ended = await tx
    .update(runs)
    .set({ status: "stopped", until: null, endedAt: new Date() })
    .where(and(eq(runs.threadId, threadId), inArray(runs.status, waits)))
    .returning({ id: runs.id, lease: runs.lease });
  for (const run of ended) {
    await correctEnd(tx, run, "stopped");
    await refuseOpen(tx, run.id);
  }
}

async function refuseOpen(tx: Tx, runId: string) {
  const all = (...status: Operation["status"][]) =>
    and(eq(operations.runId, runId), inArray(operations.status, status));
  await tx
    .update(operations)
    .set({ status: "refused", result: GONE, decidedAt: new Date() })
    .where(all("asked", "ready", "away"));
  // In the middle of it: the mail may be on its way.
  await tx.update(operations).set({ status: "unknown", result: UNKNOWN }).where(all("running"));
}

/** Somebody pressed stop. A run that works hears of it within a second. One that waits for somebody, or that no server
 * has begun with, is over at once. */
export const stop = (db: Db, userId: string, id: string) =>
  db.transaction(async (tx) => {
    const [run] = await tx
      .update(runs)
      .set({ stop: true })
      .where(and(eq(runs.id, id), eq(runs.userId, userId), inArray(runs.status, ["working", "waiting", "away"])))
      .returning();
    if (!run) return;
    const [idle] = await tx
      .select({ id: runs.id })
      .from(runs)
      .where(and(eq(runs.id, id), free));
    if (run.status !== "working" || idle) await giveUp(tx, run.threadId, ["working", "waiting", "away"]);
  });
