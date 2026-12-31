# When something is wrong and nothing failed

Somebody paid and has no access. A booking is confirmed, and its hour is free. Nothing in the log, because no code threw an error. It was never written, or somebody changed a row by hand. This asks the database every five minutes whether everything is as it must be, and tells you when it isn't.

- **A watch is a question whose answer has to be zero.** It is a query that counts, and one line that says what it means. It stands in `features/<name>/watches.server.ts`, beside the code whose promise it guards.
- **You hear when it begins, once a day while it lasts, and when it is over.** Not every five minutes.
- **It only reads.** The database refuses anything else, and stops a question after ten seconds. A question that can't be asked counts as wrong, or a typing mistake would look like good news.
- **Leave time for what is normal.** "Paid and no access" is true for a second in every purchase. Ask for payments that are older than ten minutes.
- **The line goes to a chat.** Numbers are fine, names of people aren't.
- Write one for each thing that costs money or trust when it is wrong. Five good ones are plenty. What the database can promise itself, with `check`, `unique` or `references`, needs none.

```ts
import { and, isNull, lt, sql } from "drizzle-orm";
import type { Watch } from "../watch/store.server.ts";
import { orders } from "./tables.server.ts";

export const unsentOrders: Watch = {
  about: "Orders that were paid more than a day ago and not sent",
  ask: (db) => db.$count(orders, and(isNull(orders.sentAt), lt(orders.paidAt, sql`now() - interval '1 day'`))),
};
```

`bun run add` gives every such file its line in `server/watches.ts`. For one that you write yourself, add it.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](jobs.md) |
| Used by | [ops](ops.md), [selling](selling.md) |
| Pages | none |
| Tables | `watches` |
| To call from your code | `askWatches`, `troubles` |
| Adds itself to | `server/rounds.ts`, `server/watches.ts` |
| Tests | `src/features/watch/watch.test.ts` |

## Where it stops

- It asks this database and nothing else. Whether the website can be reached is a question for somebody outside, see [jobs.md](jobs.md).
- It asks as often as the clock runs: every five minutes on a server, once an hour on the free plan of Vercel.
- It says how many are wrong, and not which ones. The query that finds them is yours to run.

## Build on it

- **Another question** is an export of the type `Watch` in `features/<name>/watches.server.ts` and its line in `server/watches.ts`. Give it a test with a row that is wrong and one that is right.
- **What to ask:** take each promise that costs money or trust, and count the rows that break it.
- **Keep:** it only looks. What can be mended safely is a repair in [ops.md](ops.md).

## The code

```ts title="src/features/watch/tables.server.ts"
import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });

/** What the last answers were. One row for each watch, made by itself. */
export const watches = pgTable("watches", {
  name: text().primaryKey(),
  askedAt: time("asked_at").defaultNow().notNull(),
  /** Null: it couldn't be asked. */
  count: integer().default(0),
  /** When it began to be wrong, and when somebody was told last. Null while everything is fine. */
  since: time("since"),
  toldAt: time("told_at"),
});
```

```ts title="src/features/watch/store.server.ts"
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
```

```ts title="src/features/watch/rounds.server.ts"
import * as all from "../../server/watches.ts";
import type { Round } from "../jobs/http.server.ts";
import { askWatches } from "./store.server.ts";

export const watch: Round = (db, tell) => askWatches(db, all, tell);
```

```ts title="src/server/watches.ts"
// What must never be, and somebody hears of it. Every features/<name>/watches.server.ts has a line here.
export * from "../features/watch/watches.server.ts";
```

```ts title="src/features/watch/watches.server.ts"
import { sql } from "drizzle-orm";
import type { Watch } from "./store.server.ts";

/** When none are left, every page waits and then fails. More servers need a smaller DATABASE_CONNECTIONS, or a pooler. */
export const fullDatabase: Watch = {
  about: "Connections to the database in use, more than 80 % of what it allows",
  async ask(db) {
    const [one] = await db
      .select({
        used: sql<number>`count(*)::int`,
        most: sql<number>`current_setting('max_connections')::int`,
      })
      .from(sql`pg_stat_activity`);
    const { used, most } = one!;
    return used > most * 0.8 ? used : 0;
  },
};
```

```ts title="src/features/watch/watch.test.ts"
import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { isNotNull, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as everything from "../../server/watches.ts";
import { askWatches, troubles, type Watch } from "./store.server.ts";
import { watches } from "./tables.server.ts";

let db: Db;
let [told, asked, count]: [string[], number, number] = [[], 0, 0];
const all = {
  unsent: {
    about: "Paid and not sent",
    ask: () => {
      asked++;
      return Promise.resolve(count);
    },
  },
} satisfies Record<string, Watch>;
const tell = (text: string) => Promise.resolve(void told.push(text));
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  [told, asked, count] = [[], 0, 0];
  await db.delete(watches);
});
afterAll(() => quiet.mockRestore());
/** As if so much time had gone by. */
const pass = (time: string) =>
  db.update(watches).set({
    askedAt: sql`${watches.askedAt} - ${time}::interval`,
    since: sql`${watches.since} - ${time}::interval`,
    toldAt: sql`${watches.toldAt} - ${time}::interval`,
  });

test("it says when something begins to be wrong, once a day while it lasts, and when it is over", async () => {
  await askWatches(db, all, tell);
  expect([asked, told]).toEqual([1, []]);
  count = 2;
  await askWatches(db, all, tell);
  // Not yet: it was asked just now.
  expect(asked).toBe(1);
  await pass("6 minutes");
  await askWatches(db, all, tell);
  expect(told).toEqual(["Paid and not sent: 2"]);
  expect(await troubles(db, all)).toMatchObject([{ name: "unsent", about: "Paid and not sent", count: 2 }]);
  // Mended, and seen at once.
  count = 0;
  expect(await troubles(db, all)).toEqual([]);
  count = 2;
  for (let hour = 0; hour < 23; hour++) {
    await pass("1 hour");
    await askWatches(db, all, tell);
  }
  expect(told).toHaveLength(1);
  count = 3;
  await pass("2 hours");
  await askWatches(db, all, tell);
  expect(told.at(-1)).toBe("Paid and not sent: 3");
  count = 0;
  await pass("6 minutes");
  await askWatches(db, all, tell);
  expect(told).toEqual(["Paid and not sent: 2", "Paid and not sent: 3", "Fine again. Paid and not sent: 0"]);
  expect(await db.$count(watches, isNotNull(watches.since))).toBe(0);
});

test("of several servers one asks", async () => {
  await Promise.all(Array.from({ length: 5 }, () => askWatches(db, all, tell)));
  expect(asked).toBe(1);
});

test("what couldn't be told is told the next time", async () => {
  count = 1;
  await expect(askWatches(db, all, () => Promise.reject(new Error("no chat")))).rejects.toThrow("no chat");
  await pass("6 minutes");
  await askWatches(db, all, tell);
  expect(told).toEqual(["Paid and not sent: 1"]);
});

test("a new question is asked at once, also when others are gone", async () => {
  await askWatches(db, { old: all.unsent, older: all.unsent }, tell);
  asked = 0;
  await askWatches(db, all, tell);
  expect(asked).toBe(1);
});

const some = (text: string) => (text.startsWith("Second") ? tell(text) : Promise.reject(new Error("no chat")));
test("one that can't be told doesn't stop the others", async () => {
  count = 1;
  const about = "Second";
  const both = { first: all.unsent, second: { ...all.unsent, about } };
  await expect(askWatches(db, both, some)).rejects.toThrow("no chat");
  expect(told).toEqual(["Second: 1"]);
});

test("a slow old answer doesn't replace a newer one", async () => {
  const slow: Watch = {
    about: "Paid and not sent",
    ask: () => {
      // Another server asks after us and is faster. This Postgres has one connection, so it gets its turn right after
      // the question and before our answer is written.
      const askedAt = sql`now() + interval '1 second'`;
      void db.update(watches).set({ askedAt, count: 0 }).execute();
      return Promise.resolve(5);
    },
  };
  await askWatches(db, { unsent: slow }, tell);
  expect(await db.select().from(watches)).toMatchObject([{ count: 0, since: null }]);
  expect(told).toEqual([]);
});

test("a question that fails is no good news, and one that changes something is refused", async () => {
  const change: Watch = {
    about: "Sneaky",
    ask: async (tx) => {
      await tx.delete(watches);
      return 0;
    },
  };
  await askWatches(db, { change, unsent: all.unsent }, tell);
  expect(told).toEqual(["Sneaky: the question failed, see the log"]);
  expect(await db.$count(watches)).toBe(2);
});

test("every question of this project can be asked, and nothing is wrong in an empty database", async () => {
  await askWatches(db, everything, tell);
  expect(told).toEqual([]);
});
```
