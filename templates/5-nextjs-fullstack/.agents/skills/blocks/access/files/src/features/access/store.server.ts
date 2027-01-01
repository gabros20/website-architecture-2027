import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull, lte, min, notInArray, or, type SQL, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { access, credits, root, spent, taken } from "./tables.server.ts";

// Whoever writes to several of these tables goes in this order, or two could wait for each other: the source, `spent`,
// `credits`, `access`.

export interface Gives {
  access?: readonly string[];
  credits?: Readonly<Record<string, number>>;
  /** Without it, from now on. */
  starts?: Date;
  /** Null: for good. */
  ends?: Date | null;
}
const now = sql`now()`;

/** The names under which somebody may own something: themselves, their teams, everyone. */
export const me = (userId: string, ...more: string[]) => [`user:${userId}`, ...more, "everyone"];

const hash = (text: string) => createHash("sha256").update(text).digest();
/** A secret for a link. Keep `ownerOf(code)`: whoever can read the database can't open it. */
export const newCode = () => randomBytes(16).toString("base64url");
/** Whether it can be one of these. Ask before you `pass` on what a visitor typed: "LAUNCH" owns something too, and that is
 * for everybody who knows it. */
export const isSecret = (code: string) => /^[\w-]{22}$/.test(code);
export const ownerOf = (code: string) => `code:${hash(code).toString("base64url")}`;
/** An id for `spend` that is the same for the same words. */
export const idOf = (text: string) =>
  hash(text)
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-$3-$4-$5");

/** One change of a source at a time, also when it is new and there is no row to lock yet. */
const alone = (tx: Tx, source: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${source}, 0))`);

/** Whether this source has ever given something. */
export const known = async (db: Db, source: string) =>
  (await db.$count(access, eq(access.source, source))) + (await db.$count(credits, eq(credits.source, source))) > 0;

const stillOpen = or(isNull(credits.ends), gt(credits.ends, now));

/** Sets what a source gives from now on. `owner` counts the first time: whoever was handed it since then keeps it. */
export const give = (db: Db, source: string, owner: string, gives: Gives) =>
  db.transaction(async (tx) => {
    await alone(tx, source);
    const { starts, ends = null } = gives;
    const over = ends !== null && ends.getTime() <= Date.now();
    const [whats, kinds] = over ? [[], {}] : [[...(gives.access ?? [])], gives.credits ?? {}];
    const [had] = await tx
      .select({ owner: access.owner })
      .from(access)
      .where(eq(access.source, source))
      .union(tx.select({ owner: credits.owner }).from(credits).where(eq(credits.source, source)))
      .limit(1);
    const mine = had?.owner ?? owner;
    const open = and(eq(access.source, source), or(isNull(access.ends), gt(access.ends, now)));
    await tx
      .update(credits)
      .set({ amount: sql`least(${credits.amount}, ${credits.used})`, ends: now, why: "No longer part of it" })
      .where(and(eq(credits.source, source), stillOpen, notInArray(credits.kind, Object.keys(kinds))));
    for (const [kind, amount] of Object.entries(kinds))
      await tx
        .insert(credits)
        .values({ source, owner: mine, kind, amount, ends, ...(starts && { starts }) })
        .onConflictDoUpdate({ target: [credits.source, credits.kind], set: { amount, ends, why: null } });
    await tx
      .update(access)
      .set({ ends: now, why: "No longer part of it" })
      .where(and(open, notInArray(access.what, whats)));
    for (const what of whats) {
      const kept = await tx
        .update(access)
        .set({ ends, why: null })
        .where(and(open, eq(access.what, what)))
        .returning({ what: access.what });
      if (!kept.length)
        await tx
          .insert(access)
          .values({ source, owner: mine, what, ends, ...(starts && { starts }) })
          .onConflictDoUpdate({ target: [access.source, access.what, access.starts], set: { ends, why: null } });
    }
  });

/** For the `where` of a query: this source, or something that came out of it. The first line is for the index. */
export const under = (column: typeof access.source | typeof credits.source, source: string | SQL) =>
  and(eq(root(column), root(source)), or(eq(column, source), sql`starts_with(${column}, (${source})::text || '/')`));

/** From now on a source gives nothing, and neither does what came out of it. With `undo` it is as if it had never been:
 * for money that went back. */
export const end = (db: Db, source: string, why: string, { undo = false } = {}) =>
  db.transaction(async (tx) => {
    await alone(tx, source);
    // First the credits. Whoever is spending them now has them locked, and what comes out of them is there afterwards.
    await tx
      .update(credits)
      .set({ amount: sql`least(${credits.amount}, ${credits.used})`, ends: now, why })
      .where(and(under(credits.source, source), stillOpen));
    await tx
      .update(access)
      .set({ ends: undo ? access.starts : sql`greatest(${access.starts}, now())`, why })
      .where(and(under(access.source, source), undo ? undefined : or(isNull(access.ends), gt(access.ends, now))));
  });

const whose = (owners: string[], what: string | SQL, at?: Date) =>
  and(
    inArray(access.owner, owners),
    eq(access.what, what),
    lte(access.starts, at ?? now),
    or(isNull(access.ends), gt(access.ends, at ?? now)),
  );

/** For the `where` of a query: whether one of these names may use it. `at` is a day in the past, such as the one an
 * issue came out. */
export const may = (db: Db, owners: string[], what: string | SQL, at?: Date) =>
  sql<boolean>`exists ${db
    .select({ one: sql`1` })
    .from(access)
    .where(whose(owners, what, at))}`;

/** The same as an answer, for a page or a limit. */
export const has = async (db: Db, owners: string[], what: string, at?: Date) =>
  (await db.$count(access, whose(owners, what, at))) > 0;

/** Since when somebody may use it, for lessons that open one after the other. Null: not at all. */
export const since = async (db: Db, owners: string[], what: string) =>
  (
    await db
      .select({ at: min(access.starts) })
      .from(access)
      .where(whose(owners, what))
  )[0]!.at;

const mineNow = (owner: string, kind: string) =>
  and(eq(credits.owner, owner), eq(credits.kind, kind), lte(credits.starts, now), stillOpen);

export async function left(db: Db, owner: string, kind: string) {
  const [sum] = await db
    .select({ left: sql<number>`coalesce(sum(${credits.amount} - ${credits.used}), 0)::int` })
    .from(credits)
    .where(mineNow(owner, kind));
  return sum!.left;
}

/** Takes credits, and does the work that they are for in the same step: a job, a row, a right. `work` gets the source
 * they came from. It runs once for each id, so a second click does nothing. When there are too few credits it throws,
 * and nothing has changed. Null: the work isn't in this database. The answer says whether this was the first time. */
export const spend = (
  db: Db,
  { id, owner, kind, amount = 1 }: { id: string; owner: string; kind: string; amount?: number },
  work: ((tx: Tx, source: string) => Promise<unknown>) | null,
) =>
  db.transaction(async (tx) => {
    if (!Number.isSafeInteger(amount) || amount < 1) throw new Error(`Not a number of credits: ${amount}`);
    // The same id at the same moment waits here, even when it asks for something else.
    if (!(await tx.insert(spent).values({ id, kind }).onConflictDoNothing().returning()).length) return false;
    const rows = await tx
      .select()
      .from(credits)
      .where(mineNow(owner, kind))
      .orderBy(sql`${credits.ends} nulls last`, credits.source)
      .for("update");
    // A source with less than nothing counts too, or a team with too many people could add one more.
    if (rows.reduce((sum, row) => sum + row.amount - row.used, 0) < amount) throw new Expected("credits");
    let open = amount;
    let from: string | undefined;
    for (const { source, amount: all, used } of rows) {
      const some = Math.min(open, all - used);
      if (some <= 0) continue;
      await tx
        .update(credits)
        .set({ used: used + some })
        .where(and(eq(credits.source, source), eq(credits.kind, kind)));
      await tx.insert(taken).values({ id, source, amount: some });
      from ??= source;
      open -= some;
    }
    await work?.(tx, from!);
    return true;
  });

/** Gives credits back to where they came from. `used` is how many were needed in the end, so saying it twice changes
 * nothing. Without it, all of them: then it is as if nobody had clicked, and the same id may try again. */
export const giveBack = (db: Db, id: string, { used = 0 } = {}) =>
  db.transaction(async (tx) => {
    if (!Number.isSafeInteger(used) || used < 0) throw new Error(`Not a number of credits: ${used}`);
    const [one] = await tx.select().from(spent).where(eq(spent.id, id)).for("update");
    if (!one) return;
    const rows = await tx
      .select()
      .from(taken)
      .where(eq(taken.id, id))
      .orderBy(sql`${taken.source} desc`);
    let open = rows.reduce((sum, { amount }) => sum + amount, 0) - used;
    for (const { source, amount } of rows) {
      const some = Math.min(open, amount);
      if (some <= 0) break;
      await tx
        .update(credits)
        .set({ used: sql`${credits.used} - ${some}` })
        .where(and(eq(credits.source, source), eq(credits.kind, one.kind)));
      const mine = and(eq(taken.id, id), eq(taken.source, source));
      if (some === amount) await tx.delete(taken).where(mine);
      else
        await tx
          .update(taken)
          .set({ amount: amount - some })
          .where(mine);
      open -= some;
    }
    if (!used) await tx.delete(spent).where(eq(spent.id, id));
  });

/** Hands everything that one name owns to another, for whoever opens a link: pass(tx, ownerOf(code), `user:${id}`).
 * False: there is nothing, or somebody was faster. */
export const pass = (db: Db, from: string, to: string) =>
  db.transaction(async (tx) => {
    const sources = await tx
      .select({ source: access.source })
      .from(access)
      .where(eq(access.owner, from))
      .union(tx.select({ source: credits.source }).from(credits).where(eq(credits.owner, from)));
    // `give` waits for these, or it could write the old name once more.
    for (const { source } of sources.toSorted((a, b) => (a.source < b.source ? -1 : 1))) await alone(tx, source);
    const some = await tx
      .update(credits)
      .set({ owner: to })
      .where(eq(credits.owner, from))
      .returning({ to: credits.owner });
    const more = await tx
      .update(access)
      .set({ owner: to })
      .where(eq(access.owner, from))
      .returning({ to: access.owner });
    return some.length + more.length > 0;
  });
