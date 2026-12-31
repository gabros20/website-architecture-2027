import { eq } from "drizzle-orm";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { later } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";

export interface Incident {
  /** The id of the task at the agent service. */
  task: string;
  text: string;
  /** Milliseconds, like Date.now(). */
  since: number;
}
const Report = z.object({ solved: z.boolean(), words: z.string() });

/** Gives an alarm to an agent. False when a person has to hear it at once: there is no agent, it is busy with another
 * alarm, or this couldn't even be written down. */
export async function handOver(db: Db, text: string) {
  const { OPS_AGENT_URL, OPS_AGENT_KEY } = env();
  if (!OPS_AGENT_URL || !OPS_AGENT_KEY) return false;
  try {
    return await db.transaction(async (tx) => {
      if (await tx.$count(jobs, eq(jobs.kind, "incident"))) return false;
      await later(tx, "incident", { task: crypto.randomUUID(), text, since: Date.now() });
      return true;
    });
  } catch (error) {
    console.error(error);
    return false;
  }
}

/** Starts the agent, or asks how far it is: the same id is the same task. Null while it works. */
export async function askAgent({ task: id, text: alarm }: Incident, signal: AbortSignal) {
  const { OPS_AGENT_URL, OPS_AGENT_KEY, SITE_URL } = env();
  const answer = await fetch(new URL("/v1/tasks", OPS_AGENT_URL), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${OPS_AGENT_KEY}` },
    body: JSON.stringify({ id, agent: "incident", text: JSON.stringify({ app: new URL(SITE_URL).host, alarm }) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (!answer.ok) throw new Error(`The agent answered ${answer.status}`);
  const { state, result } = (await answer.json()) as { state: string; result?: string };
  if (state === "working" || state === "away") return null;
  if (state !== "done") return { solved: false, words: `It ended early: ${state}` };
  const { solved, words } = Report.parse(JSON.parse(result ?? ""));
  // A model wrote this, after reading errors that somebody may have caused on purpose. In a chat it could call
  // everybody, or lead to an address.
  const plain = words.replace(/\w+:\/\/\S+/g, "(link)").replace(/[<>[\]]|@(?=everyone|here|channel)/g, "");
  return { solved, words: plain.slice(0, 2000) };
}
