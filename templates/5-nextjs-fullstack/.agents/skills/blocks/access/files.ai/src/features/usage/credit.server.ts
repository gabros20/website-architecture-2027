import { and, eq, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { idOf, spend } from "../access/store.server.ts";
import { credits, taken } from "../access/tables.server.ts";
import { DOLLAR } from "./cost.ts";
import { left, type Limit } from "./store.server.ts";

/** What one credit pays for. Sell it for more than this: it is what the provider gets. */
export const CREDIT = DOLLAR / 4;
/** What the credits are called in `give` and in your shop: { credits: { answers: 20 } }. */
const KIND = "answers";

/** How many somebody has put into answers so far. */
async function usedUp(db: Db, owner: string) {
  const [all] = await db
    .select({ many: sql<number>`coalesce(sum(${taken.amount}), 0)::int` })
    .from(taken)
    .innerJoin(credits, and(eq(credits.source, taken.source), eq(credits.kind, KIND)))
    .where(eq(credits.owner, owner));
  return all!.many;
}

/**
 * Lets credits pay when a limit of this person is full. They are taken only then, and only as many as the next call
 * needs. What a call doesn't use is there for the one after it, so a provider that is down costs nobody a credit.
 */
export function payFrom(db: Db, userId: string, limits: Limit[]) {
  const [owner, key] = [`user:${userId}`, `credits:${userId}`];
  const more = async (need: number): Promise<Limit | undefined> => {
    for (;;) {
      const many = await usedUp(db, owner);
      const most = many * CREDIT;
      const [now] = await left(db, [{ key, most }]);
      const short = need - now!.money!.left;
      if (short <= 0) return { key, most, more };
      // Two at the same moment have the same id, so only one of them takes it, and both look again.
      const id = idOf(`${key}/${many}`);
      const isThere = await spend(db, { id, owner, kind: KIND, amount: Math.ceil(short / CREDIT) }, null).then(
        () => true,
        (error: unknown) => {
          if (error instanceof Expected && error.code === "credits") return false;
          throw error;
        },
      );
      if (!isThere) return undefined;
    }
  };
  for (const limit of limits) if (!limit.shared) limit.more = more;
}
