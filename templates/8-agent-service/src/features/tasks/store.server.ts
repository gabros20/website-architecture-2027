import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { createHash } from "node:crypto";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { callers } from "../callers/tables.server.ts";
import type { By, Part, Status } from "../chat/part.ts";
import { ask, deleteThread, readEntries } from "../chat/store.server.ts";
import { pieces, runs, threads } from "../chat/tables.server.ts";
import { askPart, lastWords } from "../chat/view.ts";
import { decide, readOperations, say, stop as stopRun } from "../runs/store.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { groupKey } from "../usage/limits.ts";
import { usage, windows } from "../usage/tables.server.ts";
import type { Event, Question, Task } from "./task.ts";
import { bring, helpersOf, stopHelpers } from "../team/store.server.ts";
import { groups, isFlow, isLast, messages, tasks } from "./tables.server.ts";

export interface Wanted {
  id: string;
  agent: string;
  text: string;
  by?: By | undefined;
  dollars?: number | undefined;
  group?: { name: string; dollars: number; hours?: number | undefined } | undefined;
}

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const money = (dollars: number) => Math.round(dollars * DOLLAR);

/** Writes a task down. The same one again is the same task, also when both arrive at once. */
export async function begin(db: Db, who: { name: string; owner: string }, wanted: Wanted, agent: Agent, model: string) {
  const { id, text, by, group } = wanted;
  const { owner } = who;
  // A caller can lower what the agent may spend, never raise it.
  const most = money(Math.min(wanted.dollars ?? agent.dollars, agent.dollars));
  const asked = hash([wanted.agent, text, wanted.dollars ?? null, group?.name ?? null]);
  return db.transaction(async (tx) => {
    await tx.insert(user).values({ id: owner, caller: who.name }).onConflictDoNothing();
    if (group)
      await tx
        .insert(groups)
        .values({ owner, name: group.name, most: money(group.dollars), hours: group.hours })
        // Started again with more, a program can go on. With less it doesn't stop what is already at work.
        .onConflictDoUpdate({
          target: [groups.owner, groups.name],
          set: { most: sql`greatest(${groups.most}, excluded.most)` },
        });
    const question = { id, threadId: id, text, by, model, instructions: agent.instructions, zone: "UTC" };
    const got = await ask(tx, owner, question);
    // Somebody else has this id, or this task went on with another message since.
    if (got === "missing" || got === "busy") throw new Expected("other");
    if (got.again) {
      const [known] = await tx.select().from(tasks).where(eq(tasks.id, id));
      if (known?.asked !== asked) throw new Expected("other");
      return false;
    }
    const { name, version, tools, steps } = agent;
    await tx.insert(tasks).values({ id, owner, agent: name, version, tools, steps, most, group: group?.name, asked });
    return true;
  });
}

/** Tasks with their newest answer. */
const rows = (db: Db, where: SQL | undefined) =>
  db
    .select({
      task: tasks,
      title: threads.title,
      updatedAt: threads.updatedAt,
      run: { id: runs.id, seq: runs.seq, status: runs.status, why: runs.why },
      used: windows.used,
      guessed: windows.guessed,
      held: windows.held,
    })
    .from(tasks)
    .innerJoin(threads, eq(threads.id, tasks.id))
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .leftJoin(windows, eq(windows.key, sql`'task:' || ${tasks.id}`))
    .where(where);

type Row = Awaited<ReturnType<typeof rows>>[number];

const view = ({ task, title, updatedAt, run, ...sums }: Row, questions: Question[] = []): Task => ({
  id: task.id,
  agent: task.agent,
  version: task.version,
  group: task.group,
  parent: task.parent,
  title,
  state: run.status,
  questions,
  ...(run.why && { why: run.why }),
  dollars: {
    spent: (sums.used ?? 0) / DOLLAR,
    guessed: (sums.guessed ?? 0) / DOLLAR,
    held: (sums.held ?? 0) / DOLLAR,
    most: task.most / DOLLAR,
  },
  createdAt: task.createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
});

type Asking = { id: string; task: string };

async function questionsOf(db: Db, asking: Asking[]): Promise<Question[]> {
  if (!asking.length) return [];
  const all = await readOperations(
    db,
    asking.map((run) => run.id),
  );
  return all.flatMap((op): Question[] => {
    const part = askPart(op);
    if (op.status !== "asked" || part.type !== "ask") return [];
    const { task } = asking.find((run) => run.id === op.runId)!;
    return [{ task, call: op.callId, tool: op.tool, fields: part.fields, until: op.expiresAt.toISOString() }];
  });
}

/** Those of a task, and of everybody who works for it: whoever looks at the task has to see them. */
async function questionsUnder(db: Db, id: string) {
  const all = [id, ...(await helpersOf(db, id))];
  const asking = await db
    .select({ id: runs.id, task: runs.threadId })
    .from(runs)
    .where(and(inArray(runs.threadId, all), eq(runs.status, "waiting")));
  return questionsOf(db, asking);
}

export interface Which {
  state?: Status | undefined;
  group?: string | undefined;
  /** Only the helpers of this one. */
  parent?: string | undefined;
  before?: string | undefined;
}

/** The newest hundred. `before` is the last id of the page before. */
export async function listTasks(db: Db, owner: string, { state, group, parent, before }: Which = {}): Promise<Task[]> {
  const older =
    before &&
    sql`(${tasks.createdAt}, ${tasks.id}) < (select t.created_at, t.id from ${tasks} t where t.id = ${before} and t.owner = ${owner})`;
  const found = await rows(
    db,
    and(
      eq(tasks.owner, owner),
      state && eq(runs.status, state),
      group === undefined ? undefined : eq(tasks.group, group),
      parent === undefined ? undefined : eq(tasks.parent, parent),
      older || undefined,
    ),
  )
    .orderBy(desc(tasks.createdAt), desc(tasks.id))
    .limit(100);
  const waiting = found.filter((row) => row.run.status === "waiting");
  const questions = await questionsOf(
    db,
    waiting.map((row) => ({ id: row.run.id, task: row.task.id })),
  );
  return found.map((row) =>
    view(
      row,
      questions.filter((question) => question.task === row.task.id),
    ),
  );
}

async function find(db: Db, owner: string, id: string): Promise<Row> {
  const [row] = await rows(db, and(eq(tasks.id, id), eq(tasks.owner, owner)));
  if (!row) throw new Expected("missing");
  return row;
}

export async function readTask(db: Db, owner: string, id: string): Promise<Task> {
  const row = await find(db, owner, id);
  const { run } = row;
  const { status } = run;
  const task = {
    ...view(row, status === "waiting" || status === "away" ? await questionsUnder(db, id) : []),
    tokens: await tokensOf(db, id),
  };
  if (status === "working" || status === "away") return task;
  return { ...task, result: lastWords(await readEntries(db, id, run.seq)) };
}

const sum = (column: AnyColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

async function tokensOf(db: Db, id: string) {
  const { fresh, cached, written, output } = usage;
  const [row] = await db
    .select({ fresh: sum(fresh), cached: sum(cached), written: sum(written), output: sum(output) })
    .from(usage)
    .innerJoin(runs, eq(runs.id, usage.about))
    .where(inArray(runs.threadId, [id, ...(await helpersOf(db, id))]));
  return row!;
}

/** More words for a task. While it works they join before the next step, afterwards they are a new turn. */
export async function tell(
  db: Db,
  owner: string,
  id: string,
  message: { id: string; text: string; by?: By | undefined },
) {
  await db.transaction(async (tx) => {
    const { run, task } = await find(tx, owner, id);
    const asked = hash([id, message.text]);
    const [fresh] = await tx
      .insert(messages)
      .values({ id: message.id, task: id, asked })
      .onConflictDoNothing()
      .returning();
    if (!fresh) {
      const [known] = await tx.select().from(messages).where(eq(messages.id, message.id));
      if (known?.asked !== asked) throw new Expected("other");
      return;
    }
    if (isFlow(task) && ["working", "away"].includes(run.status))
      throw new Expected("busy", "A flow takes no words while it is at work. Stop it, or wait for its end");
    if (await say(tx, owner, run.id, message.text, message.by)) return;
    // Instructions and model stay those of the task: `ask` only takes them for a new conversation.
    const more = { ...message, threadId: id, model: "", instructions: "", zone: "UTC" };
    if (typeof (await ask(tx, owner, more)) === "string") throw new Expected("busy");
    // Whoever writes something else instead of a yes has given up what the task was at.
    if (run.status === "waiting") await stopHelpers(tx, owner, id);
  });
}

/** The yes or no to one exact call. The same answer again is fine, another one comes too late. */
export async function answer(db: Db, owner: string, id: string, { call, yes }: { call: string; yes: boolean }) {
  const { run } = await find(db, owner, id);
  try {
    await decide(db, owner, { run: run.id, call, yes });
  } catch (error) {
    if (!(error instanceof Expected)) throw error;
    const known = (await readOperations(db, [run.id])).find((op) => op.callId === call);
    if (!known?.decidedAt || yes === (known.status === "refused")) throw error;
  }
}

export async function stop(db: Db, owner: string, id: string) {
  await stopRun(db, owner, (await find(db, owner, id)).run.id);
  await stopHelpers(db, owner, id);
}

/** With its helpers, whose ids it gives back. What they cost stays in the books of the day and of the caller. `quietSince`
 * is for the one who clears up: nothing goes that somebody has written to in the meantime. */
export function remove(db: Db, owner: string, id: string, quietSince?: SQL) {
  return db.transaction(async (tx) => {
    // Locked, so a message comes before or after this. One that was before has changed the time.
    if (quietSince) {
      const its = and(eq(threads.id, id), lt(threads.updatedAt, quietSince));
      if (!(await tx.select({ id: threads.id }).from(threads).where(its).for("update")).length)
        throw new Expected("missing");
    }
    const [row] = await tx
      .select({ call: tasks.call })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.owner, owner)));
    const all = [id, ...(await helpersOf(tx, id))];
    if (!(await deleteThread(tx, owner, id))) throw new Expected("missing");
    await tx.delete(windows).where(
      inArray(
        windows.key,
        all.map((one) => `task:${one}`),
      ),
    );
    // Whoever waits for it would wait for ever.
    const seen = { strangers: false, private: false };
    if (row?.call)
      await bring(tx, row.call, { status: "stopped", why: "removed", said: "This task was removed.", seen });
    return all;
  });
}

/** Deletes tasks in which nothing happened for so many days, a hundred at a time. One that still works or waits stays,
 * and so does everybody below it. The books stay, and boxes delete themselves after a week. */
export async function forgetTasks(db: Db, days: number) {
  const old = sql`now() - interval '1 day' * ${days}`;
  const rests = sql`${runs.status} not in ('working', 'waiting', 'away')`;
  const gone = await db
    .select({ id: tasks.id, owner: tasks.owner })
    .from(tasks)
    .innerJoin(threads, eq(threads.id, tasks.id))
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .where(and(isNull(tasks.parent), lt(threads.updatedAt, old), rests))
    .limit(100);
  let count = 0;
  for (const { id, owner } of gone) if (await remove(db, owner, id, old).catch(isMissing)) count++;
  const used = db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.owner, groups.owner), eq(tasks.group, groups.name)));
  // The day of somebody who comes back every day isn't over because their old tasks are gone.
  const open = db
    .select({ key: windows.key })
    .from(windows)
    .where(
      and(
        eq(windows.key, sql`'group:' || replace(${groups.owner}, ':', '%3A') || ':' || ${groups.name}`),
        gt(windows.endsAt, sql`now()`),
      ),
    );
  const empty = await db
    .delete(groups)
    .where(and(lt(groups.createdAt, old), notExists(used), notExists(open)))
    .returning();
  if (empty.length)
    await db.delete(windows).where(
      inArray(
        windows.key,
        empty.map(({ owner, name }) => groupKey(owner, name)),
      ),
    );
  return count;
}
/** Another server was quicker, or somebody wrote something. */
const isMissing = (error: unknown) => {
  if (!(error instanceof Expected)) throw error;
};

/** What a server needs to work on an answer. */
export async function moneyOf(db: Db, id: string) {
  const [row] = await db
    .select({ task: tasks, group: groups, caller: { name: callers.name, dollars: callers.dollars } })
    .from(tasks)
    .innerJoin(user, eq(user.id, tasks.owner))
    .innerJoin(callers, eq(callers.name, user.caller))
    .leftJoin(groups, and(eq(groups.owner, tasks.owner), eq(groups.name, tasks.group)))
    .where(eq(tasks.id, id));
  const { task, group, caller } = row!;
  // What a helper spends is spent by everybody above it too.
  const above: { id: string; most: number; isFlow: boolean }[] = [];
  for (let up = task.parent; up;) {
    const [next] = await db.select().from(tasks).where(eq(tasks.id, up));
    above.push({ id: next!.id, most: next!.most, isFlow: isFlow(next!) });
    up = next!.parent;
  }
  return { task, above, caller, group };
}

/** The agent that the caller asked. Everybody it sent for works for this one. */
export async function firstAgent(db: Db, owner: string, id: string) {
  let { task } = await find(db, owner, id);
  while (task.parent) ({ task } = await find(db, owner, task.parent));
  return task.agent;
}

/** Milliseconds between two looks at a task that has just said something. */
const QUICK = 300;
/** Room for all pieces of one answer. The number of an event goes on from one answer of a task to the next. */
const ROOM = 10_000_000_000;
const rests = (status: Status) => status !== "working" && status !== "away" && status !== "waiting";

/**
 * What happened after a number, then what happens. Every event is a row, so any server can go on from any number. It
 * ends when the task does. While a question is open it stays: somebody else may answer it.
 */
export async function* follow(
  db: Db,
  owner: string,
  id: string,
  after: number,
  signal: AbortSignal,
): AsyncGenerator<Event> {
  let seen = after;
  let told: Status | undefined;
  let wait = QUICK;
  while (!signal.aborted) {
    // The state first. The other way round, a last piece saved in between would be lost.
    const { run } = await find(db, owner, id);
    const all = await db
      .select({ turn: runs.id, start: runs.seq, seq: pieces.seq, parts: pieces.parts })
      .from(pieces)
      .innerJoin(runs, eq(runs.id, pieces.runId))
      .where(
        and(
          eq(runs.threadId, id),
          gte(runs.seq, Math.floor(seen / ROOM)),
          gt(sql`${runs.seq}::bigint * ${sql.raw(String(ROOM))} + ${pieces.seq}`, seen),
        ),
      )
      .orderBy(asc(runs.seq), asc(pieces.seq));
    for (const { turn, start, seq, parts } of all) {
      seen = start * ROOM + seq;
      const end = parts.findLast((part): part is Part & { type: "end" } => part.type === "end");
      if (turn === run.id && end) told = end.status;
      yield { n: seen, turn, parts };
    }
    if (rests(run.status)) {
      // Nobody wrote an end, or wrote it into a piece that this listener has already.
      if (told !== run.status) yield { n: seen, turn: run.id, parts: [{ type: "end", status: run.status }] };
      return;
    }
    // Every look costs the database two queries. Models think for long, so with nothing new it looks less and less often.
    wait = all.length ? QUICK : Math.min(wait * 1.2, 1_000);
    await new Promise((done) => setTimeout(done, run.status === "working" ? wait : 1_000));
  }
}

/** With a database inside this process nobody else can be at work. What the last start left behind is free at once. It
 * still counts as left behind, or a task that kills the server would do that at every start. */
export const freeAll = (db: Db) =>
  db
    .update(runs)
    .set({ until: sql`now() - interval '1 second'` })
    .where(and(eq(runs.status, "working"), isNotNull(runs.until)));
