import { and, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { agreed } from "./tables.server.ts";

/** Writes down that somebody agrees. Whoever does already keeps the first time and its words. */
export const agree = (db: Db, owner: string, what: string, words: string) =>
  db.insert(agreed).values({ owner, what, words }).onConflictDoNothing();

/** False when there was nothing to take back. */
export const takeBack = async (db: Db, owner: string, what: string) =>
  (
    await db
      .update(agreed)
      .set({ takenBack: sql`now()` })
      .where(and(eq(agreed.owner, owner), eq(agreed.what, what), isNull(agreed.takenBack)))
      .returning({ id: agreed.id })
  ).length > 0;

/** For the `where` of a query: whether this owner agrees now. */
export const agrees = (db: Db, owner: string | SQL, what: string) =>
  sql<boolean>`exists ${db
    .select({ one: sql`1` })
    .from(agreed)
    .where(and(eq(agreed.owner, owner), eq(agreed.what, what), isNull(agreed.takenBack)))}`;

/** Everything somebody agreed to, for a page of theirs or for whoever asks. The newest first. */
export const agreedBy = (db: Db, owner: string) =>
  db
    .select({ what: agreed.what, words: agreed.words, at: agreed.at, takenBack: agreed.takenBack })
    .from(agreed)
    .where(eq(agreed.owner, owner))
    .orderBy(sql`${agreed.at} desc`);
