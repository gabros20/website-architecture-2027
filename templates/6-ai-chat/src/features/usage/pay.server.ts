import type { Db } from "../../server/db.server.ts";
import { limitsOf } from "./limits.ts";
import { hold, record, settle } from "./store.server.ts";

interface Paid<T> {
  got: T;
  /** What it really cost, in billionths of a dollar. */
  cost: number;
  tokens?: number;
}

/**
 * One call that costs money and answers at once. It puts the most it can cost aside, and writes down the real cost.
 * An answer in a conversation is more than that: see chat/answer.server.ts.
 */
export async function pay<T>(db: Db, userId: string, model: string, most: number, call: () => Promise<Paid<T>>) {
  const held = await hold(db, userId, limitsOf(userId), most);
  if (!held.ok) return { ok: false as const, why: "limit" as const };
  const paid = await call().catch((error: unknown) => console.error(error));
  // It never answered, so it cost nothing.
  if (!paid) {
    await settle(db, held.id, 0);
    return { ok: false as const, why: "modelDown" as const };
  }
  const { got, cost, tokens = 0 } = paid;
  await db.transaction(async (tx) => {
    await settle(tx, held.id, cost);
    await record(tx, {
      userId,
      model,
      fresh: tokens,
      cached: 0,
      written: 0,
      output: 0,
      cost,
      reported: false,
    });
  });
  return { ok: true as const, got };
}
