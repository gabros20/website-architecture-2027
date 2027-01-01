import type { Db } from "../../server/db.server.ts";
import type { Tokens } from "./cost.ts";
import { limitsOf } from "./limits.ts";
import { holdInLine, settle, type Limit } from "./store.server.ts";
import type { Labels, Task } from "./tables.server.ts";

interface Paid<T> {
  got: T;
  /** What it really cost, in billionths of a dollar. */
  cost: number;
  /** So much of it is a guess. */
  guessed?: number;
  tokens?: number | Tokens;
  /** The provider said what it cost. */
  reported?: boolean;
  /** Milliseconds until its first word. */
  first?: number | undefined;
  /** It broke off. */
  failed?: boolean;
}

/** What Node, Bun and the browsers call a line that broke after the request was on its way. */
const BROKEN = /^(ECONNRESET|EPIPE|ETIMEDOUT|ConnectionClosed|UND_ERR_(SOCKET|HEADERS_TIMEOUT|BODY_TIMEOUT))$/;

/** Whether a call that went wrong may have cost something all the same: it was sent, and nobody said how it ended. An
 * answer with a number, such as 503, is a no and free. So is a service that couldn't be reached. */
export function mayHaveCost(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code } = error as { code?: unknown };
  if (error.name === "TimeoutError" || error.name === "AbortError") return true;
  return (typeof code === "string" && BROKEN.test(code)) || mayHaveCost(error.cause);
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
 * When nobody knows what it cost, that most is what it did.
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
  let cost = 0;
  const paid = await call().catch((error: unknown) => {
    console.error(error);
    if (mayHaveCost(error)) cost = held.amount;
  });
  if (!paid) {
    const nothing = { fresh: 0, cached: 0, written: 0, output: 0, cost, guessed: cost, reported: false };
    await db.transaction(async (tx) => {
      await settle(tx, held.id, cost, [{ userId, ...noted, startedAt, failed: true, ...nothing }]);
    });
    return { ok: false as const, why: "modelDown" as const };
  }
  const { got, guessed, tokens = 0, reported = false, first, failed } = paid;
  ({ cost } = paid);
  const spent = typeof tokens === "number" ? { fresh: tokens, cached: 0, written: 0, output: 0 } : tokens;
  await db.transaction(async (tx) => {
    await settle(tx, held.id, cost, [
      { userId, ...noted, ...spent, cost, guessed, reported, startedAt, first, failed },
    ]);
  });
  return { ok: true as const, got };
}
