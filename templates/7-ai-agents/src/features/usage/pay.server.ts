import type { Db } from "../../server/db.server.ts";
import type { Tokens } from "./cost.ts";
import { limitsOf } from "./limits.ts";
import { hold, record, settle, type Limit } from "./store.server.ts";

interface Paid<T> {
  got: T;
  /** What it really cost, in billionths of a dollar. */
  cost: number;
  tokens?: number | Tokens;
  /** The provider said what it cost. */
  reported?: boolean;
}

interface More {
  /** What it was for, such as the number of a run. */
  about?: string;
  limits?: Limit[];
}

/**
 * One call that costs money and answers at once. It puts the most it can cost aside, and writes down the real cost.
 * An answer in a conversation is more than that and does its own.
 */
export async function pay<T>(
  db: Db,
  userId: string,
  model: string,
  most: number,
  call: () => Promise<Paid<T>>,
  { about, limits = limitsOf(userId) }: More = {},
) {
  const held = await hold(db, userId, limits, most);
  if (!held.ok) return { ok: false as const, why: "limit" as const, until: held.until };
  const paid = await call().catch((error: unknown) => console.error(error));
  // It never answered, so it cost nothing.
  if (!paid) {
    await settle(db, held.id, 0);
    return { ok: false as const, why: "modelDown" as const };
  }
  const { got, cost, tokens = 0, reported = false } = paid;
  const spent = typeof tokens === "number" ? { fresh: tokens, cached: 0, written: 0, output: 0 } : tokens;
  await db.transaction(async (tx) => {
    await settle(tx, held.id, cost);
    await record(tx, { userId, about, model, ...spent, cost, reported });
  });
  return { ok: true as const, got };
}
