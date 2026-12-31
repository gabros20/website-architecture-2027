# While it is yours, nobody else gets it

A person's time, a room, a machine, a home for some nights, the places of a course: things that only one can have at a time, for a period. This is the one promise behind every kind of booking, and nothing else. It has no page and no words of its own. [booking.md](booking.md) is built on it, and so is whatever you rent out or lend.

- **The database keeps the promise.** The rule `one_at_a_time` refuses two rows that overlap, however many people click at the same moment, also for code that writes past `hold`. Drizzle has no word for such a rule, so it is a migration of its own. It needs no extension.
- **Every change goes through `hold`:** book, move, confirm, extend, and a payment that arrives. It gives back what the holder had and takes what they want now, in one step. When it throws `taken`, nothing has changed.
- **Never look whether something is still held and then skip `hold`.** In between somebody else gets it. When a payment comes too late, `hold` says so, and you give the money back.
- **Things are names:** `person:anna`, `room:2`, or `tool:${id}` from a table of yours. Nobody has to create them first.
- **Several of one kind:** `{ key: "tool:drill", units: 5, count: 2 }` takes two of five. Things that go together stand in one list, and you get all of them or none.
- **A gap for cleaning or a break belongs into the period.** Then the database guards it too.
- **For a while:** with `until` it is kept while somebody pays or answers, and ends by itself. Stripe Checkout runs for at least 30 minutes, so give it a little more.
- **What is free?** `isFree` goes into the `where` of any query, for one hour or for all tools at once. It is an offer, only `hold` promises.
- Whatever is over is deleted after a month.

```ts
import { sql } from "drizzle-orm";
import { hold, isFree, letGo } from "../holds/store.server.ts";

const drill = { key: `tool:${tool.id}`, units: tool.units };
await db.transaction(async (tx) => {
  const [loan] = await tx.insert(loans).values({ toolId: tool.id, userId, starts, ends }).returning();
  await hold(tx, loan!.id, [drill], { starts, ends });
});
await letGo(db, loan.id); // It's back.
const free = isFree([drill], sql`${from}::timestamptz`, sql`${to}::timestamptz`);
```

One thing for whole days needs none of this: a table with a primary key of thing and day makes the same promise.

`race.test.ts` lets 50 people want the same hour and then makes 1,600 changes, 40 at once. It needs a real, empty Postgres: `RACE_URL=postgres://… bun test holds/race`. Run it after every change here.

## What is in it

| | |
| --- | --- |
| Used by | [booking](booking.md) |
| Pages | none |
| Tables | `claims`, `things` |
| To call from your code | `hold`, `isFree`, `letGo` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/holds/race.test.ts`, `src/features/holds/store.test.ts` |

## Where it stops

- It has no page, no words and no prices.
- It is for things with a beginning and an end. "We have 40 mugs" is a number in a column with a check that it stays above zero.
- It has no waiting list. Whoever comes too late hears `taken`.
- It counts how many of a kind are gone. When people choose one of them, as with seats, give each its own name.

## Build on it

- **Something new to hold** is a table of yours with a uuid, and that id is the `holder`. Prices, words and states stand there.
- **A calendar of what is free** asks `isFree` for all its periods in one query.
- **Paying first** is `until`, then `hold` again. When it says `taken`, give the money back.
- **Keep:** nobody writes to `claims` but `hold` and `letGo`. After a change run `race.test.ts`.

## The code

```ts title="src/features/holds/tables.server.ts"
import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const moment = { withTimezone: true, precision: 3 } as const;

/** What only one can have at a time: "person:anna", "room:2", "tool:drill". `hold` makes the row when it needs it. */
export const things = pgTable("things", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  key: text().notNull().unique(),
  /** How many of it there are. */
  units: integer().notNull(),
});

/**
 * Who has what, and when. The rule "one_at_a_time" in the migration refuses two rows that overlap, however many people
 * click at once. Drizzle has no word for such a rule, so it isn't written here.
 */
export const claims = pgTable(
  "claims",
  {
    thingId: integer("thing_id")
      .notNull()
      .references(() => things.id),
    /** Which one of several: 1, 2, 3 … */
    unit: integer().notNull(),
    /** Whoever holds it: the id of a booking, a loan, an order. This table doesn't know which. */
    holder: uuid().notNull(),
    starts: timestamp(moment).notNull(),
    /** The first moment that is free again. */
    ends: timestamp(moment).notNull(),
    /** So long it is kept while somebody pays or answers. Null: for good. */
    until: timestamp(moment),
  },
  (t) => [index().on(t.holder), index().on(t.ends)],
);
```

```sql migration="one_at_a_time"
ALTER TABLE "claims" ADD CONSTRAINT "one_at_a_time" EXCLUDE USING gist (
  int4range("thing_id", "thing_id", '[]') WITH &&,
  int4range("unit", "unit", '[]') WITH &&,
  tstzrange("starts", "ends") WITH &&
);--> statement-breakpoint
ALTER TABLE "claims" ADD CONSTRAINT "starts_before_ends" CHECK ("starts" < "ends");
```

```ts title="src/features/holds/store.server.ts"
import { and, eq, inArray, lte, type SQL, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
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
const alone = (tx: Db, holder: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${holder}, 1))`);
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
```

```ts title="src/features/holds/keep.server.ts"
import { claims } from "./tables.server.ts";

/** What is over stands in nobody's way. A month, for the question who had it last. */
export const oldClaims = { column: claims.ends, days: 30 };
```

```ts into="src/words/en.ts" after="  problems: {"
    taken: "Somebody else has this now. Please choose something else.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    taken: "Ezt időközben valaki más vitte el. Válassz másikat.",
```

```ts title="src/features/holds/store.test.ts"
import { beforeAll, beforeEach, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { hold, isFree, letGo, type Need } from "./store.server.ts";
import { claims, things } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(claims);
  await db.delete(things);
});

const [ada, ben, eve] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
const time = (clock: string) => new Date(`2027-05-03T${clock}:00Z`);
const from = (starts: string, ends: string) => ({ starts: time(starts), ends: time(ends) });
const anna: Need[] = [{ key: "person:anna" }];
const moment = (clock: string) => sql`${time(clock).toISOString()}::timestamptz`;
const free = async (needs: Need[], starts: string, ends: string, except?: string) => {
  const [row] = await db
    .select({ free: sql<boolean>`${isFree(needs, moment(starts), moment(ends), except)}` })
    .from(sql`(select 1) one`);
  return row!.free;
};

test("whoever comes second is told so, and the next one may begin when the first one ends", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  await expect(hold(db, ben, anna, from("09:30", "10:30"))).rejects.toThrow("taken");
  await expect(hold(db, ben, anna, from("08:00", "12:00"))).rejects.toThrow("taken");
  await hold(db, ben, anna, from("10:00", "11:00"));
  expect(await free([{ key: "person:ben" }], "09:00", "10:00")).toBe(true);
  await hold(db, eve, [{ key: "person:ben" }], from("09:00", "10:00"));
  expect(await db.$count(claims)).toBe(3);
});

test("the database refuses it too, when somebody writes past this function", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  const [thing] = await db.select().from(things);
  const past = db.insert(claims).values({ thingId: thing!.id, unit: 1, holder: ben, ...from("09:59", "10:30") });
  const error = await past.then(
    () => null,
    (e: Error) => String(e.cause),
  );
  expect(error).toContain("one_at_a_time");
});

test("of several, each gets one until none is left", async () => {
  const drill = { key: "tool:drill", units: 3 };
  await hold(db, ada, [{ ...drill, count: 2 }], from("09:00", "12:00"));
  expect(await free([{ ...drill, count: 2 }], "11:00", "13:00")).toBe(false);
  await expect(hold(db, ben, [{ ...drill, count: 2 }], from("11:00", "13:00"))).rejects.toThrow("taken");
  await hold(db, ben, [drill], from("11:00", "13:00"));
  expect(await free([drill], "11:00", "12:00")).toBe(false);
  expect(await free([drill], "12:00", "13:00")).toBe(true);
  expect(new Set((await db.select().from(claims)).map((one) => one.unit))).toEqual(new Set([1, 2, 3]));
});

test("two things together, or none of them", async () => {
  const both = [...anna, { key: "room:2" }];
  await hold(db, ada, [{ key: "room:2" }], from("09:00", "10:00"));
  await expect(hold(db, ben, both, from("09:00", "10:00"))).rejects.toThrow("taken");
  expect(await free(anna, "09:00", "10:00")).toBe(true);
  await hold(db, ben, both, from("10:00", "11:00"));
  expect(await free(anna, "10:00", "11:00")).toBe(false);
});

test("a move by half an hour doesn't stand in its own way, and a refused one changes nothing", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  expect(await free(anna, "09:30", "10:30")).toBe(false);
  expect(await free(anna, "09:30", "10:30", ada)).toBe(true);
  await hold(db, ada, anna, from("09:30", "10:30"));
  await hold(db, ben, anna, from("08:30", "09:30"));
  await expect(hold(db, ada, anna, from("09:00", "10:00"))).rejects.toThrow("taken");
  expect(await free(anna, "09:30", "10:30", ben)).toBe(false);
  // To another person: Anna is free again.
  await hold(db, ada, [{ key: "person:ben" }], from("09:30", "10:30"));
  expect(await free(anna, "09:30", "10:30")).toBe(true);
});

test("what was kept only for a while can go to somebody else, and then the first one hears it", async () => {
  const soon = new Date(Date.now() + 60_000);
  await hold(db, ada, anna, { ...from("09:00", "10:00"), until: soon });
  await expect(hold(db, ben, anna, from("09:00", "10:00"))).rejects.toThrow("taken");
  await db.update(claims).set({ until: sql`now() - interval '1 second'` });
  expect(await free(anna, "09:00", "10:00")).toBe(true);
  // Paid late, and nobody else wanted it.
  await hold(db, ada, anna, from("09:00", "10:00"));
  expect(await free(anna, "09:00", "10:00")).toBe(false);
  // Paid late, and somebody else was faster.
  await hold(db, ada, anna, { ...from("09:00", "10:00"), until: soon });
  await db.update(claims).set({ until: sql`now() - interval '1 second'` });
  await hold(db, ben, anna, from("09:30", "10:30"));
  await expect(hold(db, ada, anna, from("09:00", "10:00"))).rejects.toThrow("taken");
});

test("zero, less than nothing and halves are no number of things", async () => {
  for (const wrong of [{ count: 0 }, { count: -1 }, { units: 0 }, { count: 0.5 }]) {
    const needs = [{ key: "tool:drill", units: 3, ...wrong }];
    expect(() => hold(db, ada, needs, from("09:00", "10:00"))).toThrow("Not a number of tool:drill");
    expect(() => isFree(needs, moment("09:00"), moment("10:00"))).toThrow("Not a number of tool:drill");
  }
  expect(await db.$count(claims)).toBe(0);
});

test("given back is free, and a holder without anything is no problem", async () => {
  await hold(db, ada, anna, from("09:00", "10:00"));
  await letGo(db, ada);
  await letGo(db, eve);
  expect(await free(anna, "09:00", "10:00")).toBe(true);
  await expect(hold(db, ada, anna, from("10:00", "09:00"))).rejects.toThrow();
});

/** From three in the afternoon to eleven in the morning, and four hours of cleaning. */
const nights = (first: number, last: number) => ({
  starts: new Date(Date.UTC(2027, 6, first, 13)),
  ends: new Date(Date.UTC(2027, 6, last, 13)),
});
const drills = (count: number) => [{ key: "tool:drill", units: 5, count }];

test("the same for nights and days: a house with rooms, and tools that are lent out", async () => {
  const rooms = ["room:1", "room:2", "room:3"].map((key) => ({ key }));
  await hold(db, crypto.randomUUID(), [rooms[1]!], nights(10, 12));
  await expect(hold(db, crypto.randomUUID(), rooms, nights(11, 15))).rejects.toThrow("taken");
  // The next guests arrive on the day when the others leave.
  await hold(db, crypto.randomUUID(), rooms, nights(12, 15));
  await expect(hold(db, crypto.randomUUID(), [rooms[0]!], nights(14, 16))).rejects.toThrow("taken");
  await hold(db, crypto.randomUUID(), drills(3), nights(1, 8));
  await expect(hold(db, crypto.randomUUID(), drills(3), nights(5, 6))).rejects.toThrow("taken");
  await hold(db, crypto.randomUUID(), drills(2), nights(5, 6));
});
```

```ts title="src/features/holds/race.test.ts"
// Everybody at once. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test holds/race. Run it after a change in this folder.
import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { hold, letGo, type Need } from "./store.server.ts";
import { claims } from "./tables.server.ts";

const url = process.env.RACE_URL;
const at = (minutes: number) => new Date(Date.UTC(2027, 4, 3, 8) + minutes * 60_000);
const some = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const needs: Need[] = [{ key: "person:anna" }, { key: "room:1" }, { key: "drill", units: 3 }, { key: "room:2" }];

test.skipIf(!url)(
  "nothing is given twice, and nobody waits for ever",
  async () => {
    const client = postgres(url!, { max: 40, onnotice: () => {} });
    const db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: "drizzle" });

    const same = Array.from({ length: 50 }, (_, i) =>
      hold(db, crypto.randomUUID(), [needs[0]!], { starts: at((i % 5) * 10), ends: at((i % 5) * 10 + 60) }),
    );
    const said = (await Promise.allSettled(same)).filter((one) => one.status === "rejected");
    expect(said).toHaveLength(49);
    expect(new Set(said.map((one) => (one.reason as Error).message))).toEqual(new Set(["taken"]));

    // One holder, two wishes at once. It ends up with one of them and not with both.
    for (let n = 0; n < 20; n++) {
      const one = crypto.randomUUID();
      const period = { starts: at(6000 + n * 60), ends: at(6060 + n * 60) };
      await Promise.all([needs[0]!, needs[1]!].map((need) => hold(db, one, [need], period)));
      expect(await db.$count(claims, sql`${claims.holder} = ${one}`)).toBe(1);
    }

    const holders = Array.from({ length: 60 }, () => crypto.randomUUID());
    const odd: string[] = [];
    const visitor = async () => {
      for (let i = 0; i < 40; i++) {
        const starts = Math.floor(Math.random() * 60) * 15;
        const wanted = needs.filter(() => Math.random() < 0.5).toSorted(() => Math.random() - 0.5);
        const until = Math.random() < 0.3 ? new Date(Date.now() + Math.random() * 300) : undefined;
        const period = { starts: at(starts), ends: at(starts + some([15, 30, 60, 90])), ...(until && { until }) };
        const change = Math.random() < 0.2 ? letGo(db, some(holders)) : hold(db, some(holders), wanted, period);
        await change.catch(
          (error: Error) => error.message !== "taken" && odd.push(String((error.cause as Error | undefined) ?? error)),
        );
      }
    };
    await Promise.all(Array.from({ length: 40 }, visitor));
    expect(odd).toEqual([]);
    expect(await db.$count(claims)).toBeGreaterThan(10);
    const twice = await db.execute(sql`select 1 from claims a join claims b on a.ctid < b.ctid
    and a.thing_id = b.thing_id and a.unit = b.unit and tstzrange(a.starts, a.ends) && tstzrange(b.starts, b.ends)`);
    expect(twice).toHaveLength(0);
    await client.end();
  },
  60_000,
);
```
