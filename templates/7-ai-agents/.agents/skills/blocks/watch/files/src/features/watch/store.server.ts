import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Tell } from "../jobs/http.server.ts";
import { watches } from "./tables.server.ts";

/** A question whose answer has to be zero. `about` says what it is when it isn't, for a chat and without names. */
export interface Watch {
  about: string;
  ask: (db: Db) => Promise<number>;
}

const MINUTES = 5;

/** The answer, or null when there is none. It can't change anything, and it can't keep the database busy for long. */
const answerOf = (db: Db, name: string, { ask }: Watch) =>
  db
    .transaction(
      async (tx) => {
        await tx.execute(sql`set local statement_timeout = '10s'`);
        return ask(tx);
      },
      { accessMode: "read only" },
    )
    .catch((error: unknown) => {
      console.error(`WATCH ${name}:`, error);
      return null;
    });

/** Asks what wasn't asked for five minutes. Of several servers one asks. */
export async function askWatches(db: Db, all: Record<string, Watch>, tell: Tell) {
  const isRecent = sql`${watches.askedAt} > now() - ${`${MINUTES} minutes`}::interval`;
  const names = Object.keys(all);
  if ((await db.$count(watches, and(isRecent, inArray(watches.name, names)))) >= names.length) return;
  const failed: unknown[] = [];
  for (const [name, watch] of Object.entries(all)) {
    const mine = await db
      .insert(watches)
      .values({ name })
      .onConflictDoUpdate({
        target: watches.name,
        set: { askedAt: sql`now()` },
        setWhere: lt(watches.askedAt, sql`now() - ${`${MINUTES} minutes`}::interval`),
      })
      // As text, because a Date has no microseconds.
      .returning({ since: watches.since, toldAt: watches.toldAt, at: sql<string>`${watches.askedAt}::text` });
    if (!mine.length) continue;
    const { since, toldAt, at } = mine[0]!;
    const count = await answerOf(db, name, watch);
    const wrong = count !== 0;
    // Told and written down together. When it can't be told, the next time says it.
    const written = db.transaction(async (tx) => {
      const again = !toldAt || Date.now() - toldAt.getTime() > 86_400_000;
      const [still] = await tx
        .update(watches)
        .set({
          count,
          since: wrong ? (since ?? sql`now()`) : null,
          toldAt: wrong ? (again ? sql`now()` : toldAt) : null,
        })
        // Somebody asked after us and knows more.
        .where(and(eq(watches.name, name), sql`${watches.askedAt} = ${at}::timestamptz`))
        .returning({ name: watches.name });
      if (!still) return;
      if (wrong && again) await tell(`${watch.about}: ${count ?? "the question failed, see the log"}`, tx);
      if (!wrong && toldAt) await tell(`Fine again. ${watch.about}: 0`, tx);
    });
    await written.catch((error: unknown) => failed.push(error));
  }
  // Only now, so that one of them can't stop the others.
  if (failed.length) throw failed[0];
}

/** What is wrong, asked again now: somebody may have just mended it. */
export async function troubles(db: Db, all: Record<string, Watch>) {
  const wrong = await db.select().from(watches).where(isNotNull(watches.since)).orderBy(watches.since);
  const now = [];
  for (const { name, since } of wrong) {
    const watch = Object.hasOwn(all, name) ? all[name]! : null;
    const count = watch && (await answerOf(db, name, watch));
    if (watch && count !== 0) now.push({ name, about: watch.about, count, since });
  }
  return now;
}
