import { and, asc, count, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { Db, Tx } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { holds, usage, windows, type Noted } from "./tables.server.ts";

/** One limit: { key: `5h:${userId}`, most: 2 * DOLLAR, hours: 5 }. Without hours it never starts again. */
export interface Limit {
  key: string;
  most: number;
  hours?: number;
  /** Everybody counts against it, such as a limit for the whole site. */
  shared?: boolean;
  /** Asked when it is full: a limit with room for so much more that takes its place, such as one from credits that were
   * bought. Every other limit with `more` steps aside too. Undefined: there is nothing more. */
  more?: (need: number) => Promise<Limit | undefined>;
}

/** Locks windows, always in the same order. Two calls that lock in different orders wait for each other forever. */
const lock = (tx: Tx, keys: string[]) =>
  tx.select().from(windows).where(inArray(windows.key, keys)).orderBy(asc(windows.key)).for("update");

/** Their id while they are there. Asked for before their limits, because deleting an account takes the locks in this
 * order too, and otherwise the two could wait for each other. */
const person = (db: Db, id: string) =>
  sql`(${db.select({ id: user.id }).from(user).where(eq(user.id, id)).for("key share")})`;

interface Asked {
  /** With less than `amount` left, this much is enough. */
  least?: number;
  minutes?: number;
  /** What stands in the books when it never comes back. */
  call?: Noted;
}

/**
 * Puts money aside before a call: the most it can cost, in every limit or in none.
 * Ask for it before each call of a model, not once for a whole answer. `soon` means that only calls that are still
 * running are in the way.
 */
export function hold(
  db: Db,
  userId: string,
  limits: Limit[],
  amount: number,
  { least = amount, minutes = 10, call }: Asked = {},
) {
  return db.transaction(async (tx) => {
    const now = new Date();
    const names = limits.map((l) => l.key).toSorted();
    await tx
      .insert(windows)
      .values(
        names.map((key) => ({
          key,
          userId: find(limits, key)?.shared ? null : person(tx, userId),
          startedAt: now,
          endsAt: ends(limits, key, now),
        })),
      )
      .onConflictDoNothing();
    // Calls that never came back, whoever made them: that person may never ask again. Another request may be clearing
    // them right now, then they are not ours.
    const lost = await tx
      .select()
      .from(holds)
      .where(and(eq(holds.spent, false), lte(holds.until, now)))
      .limit(20)
      .for("update", { skipLocked: true });
    const keys = new Set([...names, ...lost.flatMap((l) => l.lines.map((line) => line.key))]);
    const rows = new Map((await lock(tx, [...keys])).map((row) => [row.key, row]));

    // These start from new numbers. The others only grow, all in one statement.
    const changed = new Set<string>();
    for (const { lines, amount: gone } of lost)
      for (const line of lines) {
        const row = rows.get(line.key);
        if (row?.startedAt.toISOString() !== line.startedAt) continue;
        Object.assign(row, { held: row.held - gone, used: row.used + gone, guessed: row.guessed + gone });
        changed.add(row.key);
      }
    for (const row of rows.values())
      if (row.endsAt && row.endsAt <= now && names.includes(row.key)) {
        Object.assign(row, { used: 0, guessed: 0, held: 0, startedAt: now, endsAt: ends(limits, row.key, now) });
        changed.add(row.key);
      }

    const room = (l: Limit) => l.most - rows.get(l.key)!.used - rows.get(l.key)!.held;
    const full = limits.filter((l) => room(l) < least);
    const given = Math.floor(Math.min(amount, ...limits.map(room)));
    if (!full.length) for (const key of names) rows.get(key)!.held += given;
    for (const key of changed) await tx.update(windows).set(rows.get(key)!).where(eq(windows.key, key));
    const others = full.length ? [] : names.filter((key) => !changed.has(key));
    if (others.length)
      await tx
        .update(windows)
        .set({ held: sql`${windows.held} + ${given}` })
        .where(inArray(windows.key, others));
    if (lost.length) {
      // The books say the same as the limits, or nobody could find out where the money went.
      await tx.insert(usage).values(lost.map((l) => never(l, l.amount)));
      await tx
        .update(holds)
        .set({ spent: true })
        .where(
          inArray(
            holds.id,
            lost.map((l) => l.id),
          ),
        );
    }

    if (full.length) {
      // The one that opens last is the one to tell people about.
      const opens = (l: Limit) => rows.get(l.key)!.endsAt;
      // Nothing helps against one without `more`, so it goes first, or somebody would buy for nothing.
      const firm = full.filter((l) => !l.more);
      const last = (firm.length ? firm : full).reduce((a, b) =>
        opens(a) && (!opens(b) || opens(b)! > opens(a)!) ? b : a,
      );
      const soon = limits.every((l) => rows.get(l.key)!.used + least <= l.most);
      return { ok: false as const, soon, until: opens(last), full: last.key };
    }
    const lines = names.map((key) => ({ key, startedAt: rows.get(key)!.startedAt.toISOString() }));
    const until = new Date(now.getTime() + minutes * 60_000);
    const [row] = await tx
      .insert(holds)
      .values({ userId, amount: given, call, lines, until })
      .returning({ id: holds.id });
    return { ok: true as const, id: row!.id, amount: given };
  });
}

/** So many milliseconds somebody with credits waits for their own running calls. */
const PATIENCE = 2_000;

interface Line extends Asked {
  /** The longest it waits. */
  seconds?: number;
  /** False ends the waiting, for example when somebody presses stop. */
  goOn?: () => boolean;
}

/**
 * The same, and waits while only running calls are in the way. They put aside what the longest answer would cost, and
 * most of that comes back in a moment. Without this, a few at once would hear that a limit is reached that isn't.
 */
export async function holdInLine(
  db: Db,
  userId: string,
  limits: Limit[],
  amount: number,
  { seconds = 60, goOn = () => true, ...asked }: Line = {},
) {
  const began = Date.now();
  for (;;) {
    const held = await hold(db, userId, limits, amount, asked);
    // What running calls have put aside costs nothing extra, but whoever has paid doesn't wait long for it.
    const waits = !held.ok && held.soon && Date.now() < began + PATIENCE;
    const more = held.ok || waits ? undefined : find(limits, held.full)?.more;
    const next = await more?.(asked.least ?? amount);
    if (next) {
      limits = [...limits.filter((l) => !l.more), next];
      continue;
    }
    if (held.ok || !held.soon || Date.now() > began + seconds * 1000 || !goOn()) return held;
    // Not all at the same moment.
    await new Promise((done) => setTimeout(done, 200 + Math.random() * 200));
  }
}

const find = (limits: Limit[], key: string) => limits.find((l) => l.key === key);
const ends = (limits: Limit[], key: string, from: Date) => {
  const hours = find(limits, key)?.hours;
  return hours ? new Date(from.getTime() + hours * 3_600_000) : null;
};

/** The row of a call that never came back. */
const never = ({ userId, call }: typeof holds.$inferSelect, cost: number) => ({
  ...(call ?? { model: "unknown" }),
  userId,
  cost,
  guessed: cost,
  fresh: 0,
  cached: 0,
  written: 0,
  output: 0,
  reported: false,
  failed: true,
});

type Row = typeof usage.$inferInsert;

/** Puts the real cost in the place of the hold, and writes the calls into the books. Calling it twice settles once. The
 * books come first, see `person`. */
export async function settle(tx: Tx, id: string | null, cost: number, calls: Row[] = []) {
  for (const call of calls) await record(tx, call);
  if (!id) return;
  const [put] = await tx.delete(holds).where(eq(holds.id, id)).returning();
  if (!put) return;
  // It came back after all, and its real cost gets a row of its own.
  if (put.spent) await tx.insert(usage).values(never(put, -put.amount));
  const started = new Map(put.lines.map((line) => [line.key, line.startedAt]));
  // Locked first and in order: updating straight away takes the locks in any order.
  const rows = await lock(tx, [...started.keys()]);
  // A window that started again since then has forgotten this hold already.
  const same = rows.filter((row) => row.startedAt.toISOString() === started.get(row.key)).map((row) => row.key);
  if (!same.length) return;
  // What counted as spent was a guess from beginning to end.
  const before = put.spent ? put.amount : 0;
  const guessed = calls.reduce((all, call) => all + (call.guessed ?? 0), 0);
  const change = {
    used: sql`${windows.used} + ${cost - before}`,
    guessed: sql`${windows.guessed} + ${guessed - before}`,
    held: sql`${windows.held} - ${put.amount - before}`,
  };
  await tx.update(windows).set(change).where(inArray(windows.key, same));
}

/** Writes one call into the ledger. When its person is gone by now, it was paid for all the same. */
export const record = (db: Db, { userId, ...row }: Row) =>
  db.insert(usage).values({ ...row, userId: userId ? person(db, userId) : null });

/** What is left of each limit, from 1 to 0, and when it starts again. Of one that everybody shares no amounts: they would
 * say what the others spend. */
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
  return limits.map(({ key, most, shared }) => {
    const row = rows.find((r) => r.key === key);
    const isOn = row && (!row.endsAt || row.endsAt > now);
    const { used, guessed, held } = isOn ? row : { used: 0, guessed: 0, held: 0 };
    const rest = Math.max(0, most - used - held);
    const money = shared ? null : { sure: used - guessed, guessed, running: held, left: rest };
    return { key, left: rest / most, until: isOn ? row.endsAt : null, money };
  });
}

const sum = (what: SQL) => sql<string>`sum(${what})`.mapWith(Number);

/** What calls cost, and how much of it is a guess. For a `select` over `usage`. */
export const spent = { cost: sum(sql`${usage.cost}`), guessed: sum(sql`${usage.guessed}`) };

/** What somebody used in the last 30 days, by day and model. */
export function byDay(db: Db, userId: string) {
  const day = sql<string>`to_char(${usage.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
  return db
    .select({
      day,
      model: usage.model,
      calls: count(),
      tokens: sum(sql`${usage.fresh} + ${usage.cached} + ${usage.written} + ${usage.output}`),
      ...spent,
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
