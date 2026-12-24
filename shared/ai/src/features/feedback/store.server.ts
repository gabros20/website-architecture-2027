import { and, eq } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { runs } from "../chat/tables.server.ts";
import type { Opinion } from "./opinion.ts";
import { feedback } from "./tables.server.ts";

/** Saves what somebody thinks of an answer, or takes it back when they have no opinion any more. */
export async function rate(db: Db, userId: string, runId: string, opinion?: Opinion) {
  const mine = and(eq(runs.id, runId), eq(runs.userId, userId));
  const [run] = await db.select({ id: runs.id }).from(runs).where(mine);
  if (!run) throw new Expected("noConversation");
  if (!opinion) {
    await db.delete(feedback).where(eq(feedback.runId, runId));
    return;
  }
  const values = { good: opinion.good, reason: opinion.reason || null, better: opinion.better || null };
  await db
    .insert(feedback)
    .values({ runId, userId, ...values })
    .onConflictDoUpdate({ target: feedback.runId, set: values });
}

/** The opinions in one conversation, by answer. */
export async function opinionsOf(db: Db, userId: string, threadId: string) {
  const rows = await db
    .select({ run: feedback.runId, good: feedback.good })
    .from(feedback)
    .innerJoin(runs, eq(runs.id, feedback.runId))
    .where(and(eq(feedback.userId, userId), eq(runs.threadId, threadId)));
  return Object.fromEntries(rows.map(({ run, good }) => [run, good]));
}
