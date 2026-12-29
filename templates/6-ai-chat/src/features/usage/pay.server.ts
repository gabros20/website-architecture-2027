import type { Db } from "../../server/db.server.ts";
import type { Tokens } from "./cost.ts";
import { limitsOf } from "./limits.ts";
import { holdInLine, record, settle, type Limit } from "./store.server.ts";
import type { Labels, Task } from "./tables.server.ts";

interface Paid<T> {
  got: T;
  /** What it really cost, in billionths of a dollar. */
  cost: number;
  tokens?: number | Tokens;
  /** The provider said what it cost. */
  reported?: boolean;
  /** Milliseconds until its first word. */
  first?: number | undefined;
  /** It broke off. */
  failed?: boolean;
}

/** What it is for and what it counts against. */
export interface Purse {
  /** What it was for, such as the number of a run. */
  about?: string;
  task?: Task;
  labels?: Labels | undefined;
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
  { about, task, labels, limits }: Purse = {},
) {
  const noted = { model, about, task, labels };
  const held = await holdInLine(db, userId, limits ?? (await limitsOf(db, userId)), most, { call: noted });
  if (!held.ok) return { ok: false as const, why: "limit" as const, until: held.until };
  const startedAt = new Date();
  const paid = await call().catch((error: unknown) => console.error(error));
  // It never answered, so it cost nothing.
  if (!paid) {
    const nothing = { fresh: 0, cached: 0, written: 0, output: 0, cost: 0, reported: false };
    await db.transaction(async (tx) => {
      await settle(tx, held.id, 0);
      await record(tx, { userId, ...noted, startedAt, failed: true, ...nothing });
    });
    return { ok: false as const, why: "modelDown" as const };
  }
  const { got, cost, tokens = 0, reported = false, first, failed } = paid;
  const spent = typeof tokens === "number" ? { fresh: tokens, cached: 0, written: 0, output: 0 } : tokens;
  await db.transaction(async (tx) => {
    await settle(tx, held.id, cost);
    await record(tx, { userId, ...noted, ...spent, cost, reported, startedAt, first, failed });
  });
  return { ok: true as const, got };
}
