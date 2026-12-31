# While it is yours, nobody else gets it

A person's time, a room, a machine, a home for some nights, the places of a course: things that only one can have at a time, for a period. This is the one promise behind every kind of booking, and nothing else. It has no page and no words of its own. [booking](../booking/README.md) is built on it, and so is whatever you rent out or lend.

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
const id = await db.transaction(async (tx) => {
  const [loan] = await tx.insert(loans).values({ toolId: tool.id, userId, starts, ends }).returning();
  await hold(tx, loan!.id, [drill], { starts, ends });
  return loan!.id;
});
await db.transaction((tx) => letGo(tx, id)); // It's back.
const free = isFree([drill], sql`${from}::timestamptz`, sql`${to}::timestamptz`);
```

One thing for whole days needs none of this: a table with a primary key of thing and day makes the same promise.

`race.test.ts` lets 50 people want the same hour and then makes 1,600 changes, 40 at once. It needs a real, empty Postgres: `RACE_URL=postgres://… bun test holds/race`. Run it after every change here.

## What is in it

| | |
| --- | --- |
| Used by | [booking](../booking/README.md) |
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

## In your files

```ts into="src/words/en.ts" after="  problems: {"
    taken: "Somebody else has this now. Please choose something else.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    taken: "Ezt időközben valaki más vitte el. Válassz másikat.",
```
