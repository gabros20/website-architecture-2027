import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { user } from "../account/tables.server.ts";
import type { Job } from "../jobs/store.server.ts";

/** Deletes everything that somebody has at the agent service. What it cost stays in the books there. */
export async function forgetTasks({ data, signal }: Job, db: Db) {
  const { userId } = data as { userId: string };
  // This was planned a moment before the account went. When that failed, they still want to read it.
  if (await db.$count(user, eq(user.id, userId))) throw new Error("The account is still there");
  const { AGENT_URL, AGENT_KEY } = env();
  const ask = async (path: string, method = "GET") => {
    const headers = { authorization: `Bearer ${AGENT_KEY}`, for: userId };
    const answer = await fetch(new URL(path, AGENT_URL), { method, headers, signal, redirect: "error" });
    // Helpers go with the task that asked them, so some are gone before their turn.
    if (!answer.ok && !(method === "DELETE" && answer.status === 404))
      throw new Error(`The agent service answered ${answer.status}`);
    return answer.json() as Promise<{ tasks: { id: string }[] }>;
  };
  // It gives at most a hundred at once.
  for (;;) {
    const { tasks } = await ask("/v1/tasks");
    if (!tasks.length) return;
    for (const { id } of tasks) await ask(`/v1/tasks/${id}`, "DELETE");
  }
}
forgetTasks.again = true;
