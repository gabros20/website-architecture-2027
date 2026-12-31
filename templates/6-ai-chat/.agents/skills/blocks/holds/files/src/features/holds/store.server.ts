import { and, eq, inArray, lte, type SQL, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { claims, things } from "./tables.server.ts";

export interface Need {
  /** What it is, in your words: "person:anna", or `tool:${id}`. */
  key: string;
  /** How many of it there are. One without it. */
  units?: number;
  /** How many of them are wanted. One without it. */
  count?: number;
}
export interface Period {
  starts: Date;
  /** Not part of it: whoever begins at this moment is welcome. A gap for cleaning belongs in here. */
  ends: Date;
  /** Kept only so long, while somebody pays or answers. Without it: for good. */
  until?: Date;
}

const at = (moment: Date) => sql`${moment.toISOString()}::timestamptz`;
/** Zero of something would hold nothing and say that all is well. */
function counted({ key, units = 1, count = 1 }: Need) {
  if (![units, count].every((one) => Number.isSafeInteger(one) && one > 0))
    throw new Error(`Not a number of ${key}: ${count} of ${units}`);
  return { key, units, count };
}
/** One change of a holder at a time: two at once would leave it with both. */
const alone = (tx: Tx, holder: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${holder}, 1))`);
const byKey = (a: string, b: string) => (a < b ? -1 : 1);

/**
 * Gives everything in `needs` to `holder` for a period, or throws "taken" and nothing has changed. What this holder had
 * before is given back in the same step. So every change goes through here: book, move, confirm, and a payment that
 * arrives. Never look whether something is still held and skip this: in between somebody else gets it.
 */
export function hold(db: Db, holder: string, needs: Need[], { starts, ends, until }: Period) {
  const wanted = new Map(needs.map((need) => [need.key, counted(need)]));
  return db.transaction(async (tx) => {
    if (wanted.size < needs.length) throw new Error("The same thing is in the list twice");
    await alone(tx, holder);
    const had = await tx
      .selectDistinct({ key: things.key })
      .from(claims)
      .innerJoin(things, eq(things.id, claims.thingId))
      .where(eq(claims.holder, holder));
    // One after the other for each thing, and always in the same order: two people who want the same two things would
    // wait for each other for ever.
    const ids = new Map<string, number>();
    for (const key of new Set([...wanted.keys(), ...had.map((one) => one.key)].toSorted(byKey))) {
      const units = wanted.get(key)?.units ?? 1;
      const [row] = wanted.has(key)
        ? await tx
            .insert(things)
            .values({ key, units })
            .onConflictDoUpdate({ target: things.key, set: { units } })
            .returning({ id: things.id })
        : await tx.select({ id: things.id }).from(things).where(eq(things.key, key)).for("no key update");
      if (wanted.has(key)) ids.set(key, row!.id);
    }
    await tx.delete(claims).where(eq(claims.holder, holder));
    await tx.delete(claims).where(and(inArray(claims.thingId, [...ids.values()]), lte(claims.until, sql`now()`)));
    for (const [key, thingId] of ids) {
      const { units, count } = wanted.get(key)!;
      const got = await tx
        .insert(claims)
        .select(
          sql`select ${thingId}::int, one.unit, ${holder}::uuid, ${at(starts)}, ${at(ends)}, ${until ? at(until) : null}::timestamptz
          from generate_series(1, ${units}::int) one(unit)
          where not ${isTaken(sql`${thingId}::int`, sql`one.unit`, at(starts), at(ends))}
          order by one.unit limit ${count}::int`,
        )
        .returning({ unit: claims.unit });
      if (got.length < count) throw new Expected("taken");
    }
  });
}

/** Gives back everything that this holder has. */
export const letGo = (db: Db, holder: string) =>
  db.transaction(async (tx) => {
    await alone(tx, holder);
    await tx.delete(claims).where(eq(claims.holder, holder));
  });

/** Whether somebody has this unit in this period. The ranges are the ones of the rule in the database, so its index finds
 * the rows. 0 is no thing at all: nobody has had it yet. */
const isTaken = (thing: SQL, unit: SQL, starts: SQL, ends: SQL, except?: string) => sql`exists (
  select 1 from ${claims} c
  where int4range(c.thing_id, c.thing_id, '[]') && int4range(${thing}, ${thing}, '[]')
    and int4range(c.unit, c.unit, '[]') && int4range(${unit}, ${unit}, '[]')
    and tstzrange(c.starts, c.ends) && tstzrange(${starts}, ${ends})
    and (c.until is null or c.until > now())
    and c.holder is distinct from ${except ?? null}::uuid)`;

/**
 * For the `where` of any query: whether everything in `needs` is free from `starts` to `ends`. These can be columns, so
 * one query finds the free hours of a day, or the tools that are free next week. What `except` holds counts as free,
 * for somebody who wants to move. It is an offer and no promise, only `hold` promises.
 */
export const isFree = (needs: Need[], starts: SQL, ends: SQL, except?: string) =>
  and(
    ...needs.map(counted).map(
      ({ key, units, count }) => sql`(
  select count(*) from generate_series(1, ${units}::int) one(unit)
  where not ${isTaken(sql`coalesce((select id from ${things} where key = ${key}), 0)`, sql`one.unit`, starts, ends, except)}
) >= ${count}::int`,
    ),
  )!;
