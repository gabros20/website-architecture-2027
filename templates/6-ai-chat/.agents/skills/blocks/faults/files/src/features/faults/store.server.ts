import { eq, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import type { Tell } from "../jobs/http.server.ts";
import { type Fault, kindOf, readFault } from "./read.ts";
import { faults } from "./tables.server.ts";

/** More kinds than this, and something writes a new text each time. */
const MOST = 200;
const MANY: Fault = { key: "many", what: "Many more kinds of errors", place: "" };
const kindIn = (what: string) => (what === MANY.what ? what : kindOf(what));

export async function saveFault(db: Db, fault: Fault, times: number) {
  const more = { count: sql`${faults.count} + ${times}`, lastAt: sql`now()` };
  const known = await db
    .update(faults)
    .set({ ...more, place: fault.place })
    .where(eq(faults.key, fault.key))
    .returning();
  if (known.length) return;
  const one = (await db.$count(faults)) < MOST ? fault : MANY;
  await db
    .insert(faults)
    .values({ ...one, count: times })
    .onConflictDoUpdate({ target: faults.key, set: more });
}

/** On Vercel a function sleeps after its answer. This keeps it awake until the error is saved. */
const stayAwake = (work: Promise<unknown>) =>
  (globalThis as { [vercel: symbol]: { get?: () => { waitUntil?: (work: Promise<unknown>) => void } } | undefined })[
    Symbol.for("@vercel/request-context")
  ]
    ?.get?.()
    ?.waitUntil?.(work);

// Next.js bundles pages and route handlers apart, so this file is there more than once and the log only once.
declare global {
  var faults: Ears | undefined;
}
interface Ears {
  /** For a framework that knows more about where an error happened, right after it was logged. */
  placed: (error: unknown, place: string) => void;
  /** For tests: until everything is saved, and the end of it. */
  saved: () => Promise<void>;
  stop: () => void;
}
/** What comes in this time is saved together. */
const PAUSE = 50;

/** Counts what is logged as an error from now on. */
export function keepFaults(getDb: () => Promise<Db>): Ears {
  if (globalThis.faults) return globalThis.faults;
  const write = console.error;
  const waiting = new Map<string, { fault: Fault; times: number }>();
  let saving: Promise<void> | undefined;
  const save = async () => {
    try {
      await new Promise((done) => setTimeout(done, PAUSE));
      const db = await getDb();
      for (const [key, { fault, times }] of waiting) {
        waiting.delete(key);
        await saveFault(db, fault, times);
      }
    } catch (error) {
      // Through `write`: an error about saving an error must not come back here.
      write(error);
      waiting.clear();
    }
    saving = undefined;
  };
  console.error = (...what: unknown[]) => {
    write(...what);
    const fault = readFault(what);
    if (!fault) return;
    const had = waiting.get(fault.key);
    if (had) had.times++;
    else if (waiting.size < MOST) waiting.set(fault.key, { fault, times: 1 });
    saving ??= save();
    stayAwake(saving);
  };
  const stop = () => {
    console.error = write;
    globalThis.faults = undefined;
  };
  const placed = (error: unknown, place: string) => {
    const one = waiting.get(readFault([error])?.key ?? "");
    if (one) one.fault.place = place;
  };
  return (globalThis.faults = { placed, saved: async () => saving, stop });
}

const NEW = or(eq(faults.told, 0), sql`${faults.count} >= ${faults.told}::bigint * 100`);

/** Says what is new, or has become 100 times as much. When this can't be said, the next call says it. */
export const tellFaults = (db: Db, tell: Tell) =>
  db.transaction(async (tx) => {
    const some = await tx.update(faults).set({ told: faults.count }).where(NEW).returning();
    if (!some.length) return;
    const lines = some
      .slice(0, 5)
      .map(
        ({ what, place, count, firstAt }) =>
          `${kindIn(what)}${place && `, at ${place}`}. ${count} × since ${firstAt.toISOString()}`,
      );
    if (some.length > 5) lines.push(`And ${some.length - 5} more.`);
    lines.push(`What they say is in the log and in the table "faults".`);
    // Straight to a person: nobody can mend code from outside.
    await tell(`Errors in the app:\n${lines.join("\n")}`);
  });

/** The newest errors, for whoever looks into it. `what` is for people who may see the database, `kind` for everybody
 * else. */
export const openFaults = async (db: Db) => {
  const rows = await db
    .select({
      what: faults.what,
      place: faults.place,
      count: faults.count,
      firstAt: faults.firstAt,
      lastAt: faults.lastAt,
    })
    .from(faults)
    .orderBy(sql`${faults.lastAt} desc`)
    .limit(20);
  return rows.map((row) => ({ kind: kindIn(row.what), ...row }));
};
