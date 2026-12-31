import { and, eq, gt, inArray, isNull, lt, notExists, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { access, credits } from "../access/tables.server.ts";
import type { Watch } from "../watch/store.server.ts";
import { type Product, products } from "./products.ts";
import { purchases, withdrawals } from "./tables.server.ts";

const source = sql`'bought:' || ${purchases.number}`;
const now = sql`now()`;
const rights = (db: Db, what?: string) =>
  db
    .select({ one: sql`1` })
    .from(access)
    .where(
      and(
        eq(access.source, source),
        what ? eq(access.what, what) : undefined,
        or(isNull(access.ends), gt(access.ends, now)),
      ),
    );
/** `late`: so long they may be over already. */
const counted = (db: Db, { kind, late = "0" }: { kind?: string; late?: string } = {}) =>
  db
    .select({ one: sql`1` })
    .from(credits)
    .where(
      and(
        or(eq(credits.source, source), sql`starts_with(${credits.source}, ${source} || '/')`),
        kind ? eq(credits.kind, kind) : undefined,
        or(isNull(credits.ends), gt(credits.ends, sql`now() - ${late}::interval`)),
      ),
    );

/** Used up isn't missing: the row is still there. And a new month may take Stripe an hour. */
const lacks = (db: Db) =>
  Object.entries<Product>(products).flatMap(([name, { gives = [], credits: some = {} }]) => {
    const missing = [
      ...gives.map((what) => notExists(rights(db, what))),
      ...Object.keys(some).map((kind) => notExists(counted(db, { kind, late: "2 hours" }))),
    ];
    return missing.length ? [and(eq(purchases.product, name), or(...missing))] : [];
  });

/** A right that you add to a product later is missing for everybody who has it already. See "Build on it". */
export const paidWithoutAccess: Watch = {
  about: "Purchases that are paid and don't give what products.ts promises",
  ask: (db) =>
    db.$count(purchases, and(eq(purchases.state, "paid"), isNull(purchases.stop), or(sql`false`, ...lacks(db)))),
};

export const accessWithoutMoney: Watch = {
  about: "Purchases that are over and still give something",
  ask: (db) =>
    db.$count(purchases, and(eq(purchases.state, "over"), sql`(exists ${rights(db)} or exists ${counted(db)})`)),
};

export const unanswered: Watch = {
  about: "Withdrawals that nobody has answered for a week. The money has to be back within 14 days",
  ask: (db) =>
    db.$count(
      withdrawals,
      and(
        eq(withdrawals.state, "asked"),
        lt(withdrawals.createdAt, sql`now() - interval '7 days'`),
        inArray(
          withdrawals.number,
          db
            .select({ number: purchases.number })
            .from(purchases)
            .where(inArray(purchases.state, ["paid", "late"])),
        ),
      ),
    ),
};
