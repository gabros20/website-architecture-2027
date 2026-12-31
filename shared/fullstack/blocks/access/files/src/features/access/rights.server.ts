import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { access, credits, spent, taken } from "./tables.server.ts";

// "Why do I have this?" and "why not any more?", for an account page and for whoever answers the mails. These only
// read. The names come from `me(userId)` for the person themselves; for support your page asks `isStaff` first.

const isOn = (table: typeof access | typeof credits) =>
  sql<boolean>`${and(lte(table.starts, sql`now()`), or(isNull(table.ends), gt(table.ends, sql`now()`)))}`;

/** Every right of these names, the newest first: where it came from, whether it counts now, and why it ended. */
export const rightsOf = (db: Db, owners: string[]) =>
  db
    .select({
      what: access.what,
      source: access.source,
      starts: access.starts,
      ends: access.ends,
      why: access.why,
      isOn: isOn(access),
    })
    .from(access)
    .where(inArray(access.owner, owners))
    .orderBy(desc(access.starts), access.source, access.what)
    .limit(200);

/** Every credit of these names, the newest first, with how many are used. */
export const creditsOf = (db: Db, owners: string[]) =>
  db
    .select({
      kind: credits.kind,
      source: credits.source,
      amount: credits.amount,
      used: credits.used,
      starts: credits.starts,
      ends: credits.ends,
      why: credits.why,
      isOn: isOn(credits),
    })
    .from(credits)
    .where(inArray(credits.owner, owners))
    .orderBy(desc(credits.starts), credits.source, credits.kind)
    .limit(200);

/** Where the credits went, the newest first. `id` is the one that `spend` got, so your table knows what it was for.
 * What is older than 90 days can be gone, and `used` above still counts it. */
export const spentOf = (db: Db, owners: string[]) =>
  db
    .select({ id: spent.id, kind: spent.kind, source: taken.source, amount: taken.amount, at: spent.createdAt })
    .from(credits)
    .innerJoin(taken, eq(taken.source, credits.source))
    .innerJoin(spent, and(eq(spent.id, taken.id), eq(spent.kind, credits.kind)))
    .where(inArray(credits.owner, owners))
    .orderBy(desc(spent.createdAt), spent.id, taken.source)
    .limit(200);
