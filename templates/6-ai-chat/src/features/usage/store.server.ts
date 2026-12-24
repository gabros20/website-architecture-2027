import { and, asc, count, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { holds, usage, windows } from "./tables.server.ts";

/** One limit: { key: `5h:${userId}`, most: 2 * DOLLAR, hours: 5 }. Without hours it never starts again. */
export interface Limit {
  key: string;
  most: number;
  hours?: number;
  /** Everybody counts against it, such as a limit for the whole site. */
  shared?: boolean;
}

/** Locks windows, always in the same order. Two calls that lock in different orders wait for each other forever. */
const lock = (tx: Db, keys: string[]) =>
  tx.select().from(windows).where(inArray(windows.key, keys)).orderBy(asc(windows.key)).for("update");

/**
 * Puts money aside before a call: the most it can cost, in every limit or in none.
 * Ask for it before each call of a model, not once for a whole answer.
 */
export function hold(db: Db, userId: string, limits: Limit[], amount: number, minutes = 10) {
  return db.transaction(async (tx) => {
    const now = new Date();
    // Calls that never came back. Another request may be clearing them right now, then they are not ours.
    const lost = await tx
      .select()
      .from(holds)
      .where(and(eq(holds.userId, userId), eq(holds.spent, false), lte(holds.until, now)))
      .for("update", { skipLocked: true });

    const names = limits.map((l) => l.key).toSorted();
    await tx
      .insert(windows)
      .values(
        names.map((key) => ({
          key,
          userId: find(limits, key)?.shared ? null : userId,
          startedAt: now,
          endsAt: ends(limits, key, now),
        })),
      )
      .onConflictDoNothing();
    const keys = new Set([...names, ...lost.flatMap((l) => l.lines.map((line) => line.key))]);
    const rows = new Map((await lock(tx, [...keys])).map((row) => [row.key, row]));

    for (const { lines, amount: gone } of lost)
      for (const line of lines) {
        const row = rows.get(line.key);
        if (row?.startedAt.toISOString() === line.startedAt)
          Object.assign(row, { held: row.held - gone, used: row.used + gone });
      }
    for (const row of rows.values())
      if (row.endsAt && row.endsAt <= now && names.includes(row.key))
        Object.assign(row, { used: 0, held: 0, startedAt: now, endsAt: ends(limits, row.key, now) });

    const full = limits.filter((l) => rows.get(l.key)!.used + rows.get(l.key)!.held + amount > l.most);
    if (!full.length) for (const key of names) rows.get(key)!.held += amount;
    for (const row of rows.values()) await tx.update(windows).set(row).where(eq(windows.key, row.key));
    if (lost.length)
      await tx
        .update(holds)
        .set({ spent: true })
        .where(
          inArray(
            holds.id,
            lost.map((l) => l.id),
          ),
        );

    if (full.length) {
      // The one that opens last is the one to tell people about.
      const until = full.map((l) => rows.get(l.key)!.endsAt).reduce((a, b) => (a && b ? (a > b ? a : b) : null));
      return { ok: false as const, until };
    }
    const lines = names.map((key) => ({ key, startedAt: rows.get(key)!.startedAt.toISOString() }));
    const until = new Date(now.getTime() + minutes * 60_000);
    const [row] = await tx.insert(holds).values({ userId, amount, lines, until }).returning({ id: holds.id });
    return { ok: true as const, id: row!.id };
  });
}

const find = (limits: Limit[], key: string) => limits.find((l) => l.key === key);
const ends = (limits: Limit[], key: string, from: Date) => {
  const hours = find(limits, key)?.hours;
  return hours ? new Date(from.getTime() + hours * 3_600_000) : null;
};

/** Puts the real cost in the place of the hold. Calling it twice does nothing the second time. */
export function settle(db: Db, id: string, cost: number) {
  return db.transaction(async (tx) => {
    const [put] = await tx.delete(holds).where(eq(holds.id, id)).returning();
    if (!put) return;
    // Locked first and in order: updating straight away takes the locks in any order.
    const rows = await lock(
      tx,
      put.lines.map((l) => l.key),
    );
    for (const row of rows) {
      // A window that started again since then has forgotten this hold already.
      if (row.startedAt.toISOString() !== put.lines.find((l) => l.key === row.key)!.startedAt) continue;
      const change = put.spent
        ? { used: sql`${windows.used} + ${cost - put.amount}` }
        : { used: sql`${windows.used} + ${cost}`, held: sql`${windows.held} - ${put.amount}` };
      await tx.update(windows).set(change).where(eq(windows.key, row.key));
    }
  });
}

/** Writes one call into the ledger. */
export const record = (db: Db, row: typeof usage.$inferInsert) => db.insert(usage).values(row);

/** What is left of each limit, from 1 to 0, and when it starts again. */
export async function left(db: Db, limits: Limit[], now = new Date()) {
  const rows = await db
    .select()
    .from(windows)
    .where(
      inArray(
        windows.key,
        limits.map((l) => l.key),
      ),
    );
  return limits.map(({ key, most }) => {
    const row = rows.find((r) => r.key === key);
    if (!row || (row.endsAt && row.endsAt <= now)) return { key, left: 1, until: null };
    return { key, left: Math.max(0, 1 - (row.used + row.held) / most), until: row.endsAt };
  });
}

const sum = (what: SQL) => sql<string>`sum(${what})`.mapWith(Number);

/** What somebody used in the last 30 days, by day and model. */
export function byDay(db: Db, userId: string) {
  const day = sql<string>`to_char(${usage.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
  return db
    .select({
      day,
      model: usage.model,
      calls: count(),
      tokens: sum(sql`${usage.fresh} + ${usage.cached} + ${usage.written} + ${usage.output}`),
      cost: sum(sql`${usage.cost}`),
    })
    .from(usage)
    .where(
      and(
        eq(usage.userId, userId),
        gte(usage.createdAt, sql`now() - interval '30 days'`),
        // A call that nobody answered.
        sql`not (${usage.failed} and ${usage.cost} = 0)`,
      ),
    )
    .groupBy(sql`1`, usage.model)
    .orderBy(sql`1 desc`, usage.model);
}
