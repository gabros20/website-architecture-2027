import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { user } from "../account/tables.server.ts";
import { mayAct } from "../account/acting.server.ts";
import type { Job } from "../jobs/store.server.ts";

/** Asks the service for one person. */
const asking = (userId: string, signal: AbortSignal) => async (path: string, method: "GET" | "POST" | "DELETE") => {
  const { AGENT_URL, AGENT_KEY } = env();
  const headers = { authorization: `Bearer ${AGENT_KEY}`, for: userId };
  const answer = await fetch(new URL(path, AGENT_URL), { method, headers, signal, redirect: "error" });
  // Helpers go with the task that asked them, so some are gone before their turn.
  if (!answer.ok && !(method !== "GET" && answer.status === 404))
    throw new Error(`The agent service answered ${answer.status}`);
  return answer.json() as Promise<{ tasks: { id: string }[] }>;
};

/** Ends what an agent is still doing for somebody who may not act any more. Their conversations stay. */
export async function stopTasks({ data: { userId }, signal }: Job<{ userId: string }>, db: Db) {
  if (await mayAct(db, userId)) return;
  const ask = asking(userId, signal);
  for (const state of ["working", "away", "waiting"])
    for (let before = ""; ;) {
      const { tasks } = await ask(`/v1/tasks?state=${state}${before && `&before=${before}`}`, "GET");
      for (const { id } of tasks) await ask(`/v1/tasks/${id}/stop`, "POST");
      const last = tasks.at(-1);
      if (!last) break;
      before = last.id;
    }
}
stopTasks.again = true;

/** Deletes everything that somebody has at the agent service. What it cost stays in the books there. */
export async function forgetTasks({ data: { userId }, signal }: Job<{ userId: string }>, db: Db) {
  // This was planned a moment before the account went. When that failed, they still want to read it.
  if (await db.$count(user, eq(user.id, userId))) throw new Error("The account is still there");
  const ask = asking(userId, signal);
  // It gives at most a hundred at once.
  for (;;) {
    const { tasks } = await ask("/v1/tasks", "GET");
    if (!tasks.length) return;
    for (const { id } of tasks) await ask(`/v1/tasks/${id}`, "DELETE");
  }
}
forgetTasks.again = true;
