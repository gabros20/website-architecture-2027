import { and, eq, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { sessionOf, type Line } from "../../server/line.server.ts";
import { user } from "../account/tables.server.ts";
import type { Agent } from "../agents/read.server.ts";
import { mayAsk, type Caller } from "../callers/store.server.ts";
import { callers } from "../callers/tables.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { readTask } from "../tasks/store.server.ts";
import { isLast, tasks } from "../tasks/tables.server.ts";
import { limitsOfCaller } from "../usage/limits.ts";
import { hold, settle } from "../usage/store.server.ts";
import { calls } from "./tables.server.ts";

/** Minutes after which every call ends. */
export const LONGEST = 30;

export type Call = typeof calls.$inferSelect;

/** Puts the money for one answer aside. It counts against the day of the caller, not against the budget of the task:
 * a long talk shouldn't leave the agent without money for its work. */
export async function holdFor(db: Db, line: Line, { owner, caller, agent, task }: Omit<Call, "id" | "createdAt">) {
  const [its] = await db.select().from(callers).where(eq(callers.name, caller));
  const call = { model: line.model, task: "call" as const, labels: { agent, caller, conversation: task } };
  const limits = limitsOfCaller(its ?? { name: caller, dollars: 0 });
  // It stays aside until the next answer, which may be long after this one.
  return { ...(await hold(db, owner, limits, line.most, { minutes: LONGEST + 5, call })), call };
}

/** What is new about a task. `key` stays the same as long as there is nothing else to tell. */
export async function newsOf(db: Db, owner: string, id: string, told = "") {
  const [now] = await db
    .select({ run: runs.id, status: runs.status })
    .from(tasks)
    .innerJoin(runs, and(eq(runs.threadId, tasks.id), isLast))
    .where(and(eq(tasks.id, id), eq(tasks.owner, owner)));
  if (!now) return { isAtWork: false };
  if (now.status === "working") return { isAtWork: true };
  const end = `${now.run}:${now.status}`;
  if (end === told) return { isAtWork: false };
  const { questions, result = "", state } = await readTask(db, owner, id);
  if (questions.length) {
    const key = `ask:${questions.map(({ call }) => call).join()}`;
    const what = questions.map(({ tool }) => tool).join(", ");
    return { isAtWork: true, key, say: `The agent needs a yes or no from the caller, on the screen, for: ${what}` };
  }
  if (state === "waiting" || state === "away" || state === "working") return { isAtWork: true };
  const say = state === "done" ? `The result:\n\n${result}` : `It ended early (${state}). So far:\n\n${result}`;
  return { isAtWork: false, key: end, say };
}

interface Wanted {
  id: string;
  sdp: string;
  agent?: string | undefined;
}

/** Someone wants to talk with an agent. What they say belongs to the task with this id, there already or not. */
export async function takeCall(
  db: Db,
  line: Line,
  agents: Map<string, Agent>,
  who: Pick<Caller, "name" | "owner" | "agents">,
  { id, sdp, agent: wanted }: Wanted,
) {
  const { owner, name: caller } = who;
  const [task] = await db
    .select({ agent: tasks.agent })
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.owner, owner)));
  if (!task && (await db.select({ id: threads.id }).from(threads).where(eq(threads.id, id))).length)
    throw new Expected("missing");
  if (task && wanted && wanted !== task.agent) throw new Expected("other", `This task belongs to ${task.agent}`);
  const agent = agents.get(task?.agent ?? wanted ?? "");
  if (!agent) throw new Expected("noAgent");
  mayAsk(who, agent.name);
  if (agent.flow) throw new Expected("wrong", "A flow follows its steps and takes no calls");
  await db.insert(user).values({ id: owner, caller }).onConflictDoNothing();
  // One call for a task. Whoever calls again has lost the first one.
  await endCall(db, line, owner, id);

  const { key: told = "" } = await newsOf(db, owner, id);
  const row = { task: id, owner, caller, agent: agent.name, told, held: null, server: null, until: new Date() };
  const held = await holdFor(db, line, row);
  if (!held.ok) throw new Expected("noMoney");
  const free = () => db.transaction((tx) => settle(tx, held.id, 0));
  const { id: call, answer } = await line
    .open(sdp, sessionOf(agent, line.model, env().CALL_VOICE), owner)
    .catch(async (error: unknown) => {
      console.error(error);
      await free();
      throw new Expected("noLine");
    });
  const { until: _, ...values } = row;
  const added = await db
    .insert(calls)
    .values({ ...values, id: call, held: held.id })
    .onConflictDoNothing()
    .returning();
  if (!added.length) {
    await Promise.allSettled([line.hangUp(call), free()]);
    throw new Expected("busy");
  }
  return { sdp: answer, minutes: LONGEST };
}

/** With a database inside this process nobody else can be listening. */
export const freeCalls = (db: Db) => db.update(calls).set({ until: sql`now()` });

/** Whoever listens finds the row gone and leaves. Twice is fine. */
export async function endCall(db: Db, line: Line, owner: string, task: string) {
  const [gone] = await db
    .delete(calls)
    .where(and(eq(calls.task, task), eq(calls.owner, owner)))
    .returning();
  if (gone) await line.hangUp(gone.id).catch((error: unknown) => console.error(error));
}
