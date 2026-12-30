# Who agreed to what, and when

A newsletter, the terms of a tool, "I want it now and give up my 14 days". Sooner or later somebody asks: did this person agree, to which words, and when? A checkbox in a form that nobody writes down is no answer. In the EU the proof is your job, and taking it back has to be as easy as agreeing.

- **The words themselves are kept,** in the language that was shown, and not only "version 3". So it can be shown years later, whatever the page says by then.
- **A new row for each time.** Agreeing again after taking it back, or to new terms, doesn't cover up what was before.
- **Ask in the query:** `agrees(db, who, "newsletter")` goes into the `where` of everything you send.
- **New terms are a new name,** such as `terms:2027-01`. Whoever has no row for it is asked again.
- **The owner is a name,** as in [access.md](access.md): `user:…`, or `mail:` with the hash of an address for somebody without an account.
- For a newsletter, write the row when the link in the first mail is opened, and not when the form is sent: anybody can type any address.
- It stays when an account is deleted, with the id and no name. How long you need the proof is a question for your lawyer. Then give it a line in `keep.server.ts`.

```ts
const words = t.newsletter.agree; // "Send me the newsletter. I can stop it in every mail."
await agree(tx, `user:${user.id}`, "newsletter", words);

const readers = await db.select({ email: user.email }).from(user)
  .where(and(eq(user.emailVerified, true), agrees(db, sql`'user:' || ${user.id}`, "newsletter")));
```

## What is in it

| | |
| --- | --- |
| Pages | none |
| Tables | `agreed` |
| To call from your code | `agree`, `agreedBy`, `agrees`, `takeBack` |
| Tests | `src/features/agreed/agreed.test.ts` |

## Where it stops

- It has no page, no checkbox and no mail. It is the proof, and the form around it is yours.
- It isn't a cookie banner.
- Which words you need, and how long you keep them, is a question for your lawyer.

## Build on it

- **A newsletter** takes four pieces: a form from [forms.md](forms.md), a first mail with `later` from [jobs.md](jobs.md), `agree` when its link is opened, and `agrees` in the query that sends. Put a link to `takeBack` into every mail.
- **New terms** get a new name and a page that asks everybody who has no row for it.
- **Keep:** save the words that the person saw, taken from the words file at that moment.

## The code

```ts title="src/features/agreed/tables.server.ts"
import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });

export const agreed = pgTable(
  "agreed",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** A name: user:…, or mail:… with a hash. */
    owner: text().notNull(),
    what: text().notNull(),
    /** What stood beside the box, as they saw it. */
    words: text().notNull(),
    at: time("at").defaultNow().notNull(),
    takenBack: time("taken_back"),
  },
  (t) => [
    uniqueIndex("agreed_once")
      .on(t.owner, t.what)
      .where(sql`${t.takenBack} is null`),
  ],
);
```

```ts title="src/features/agreed/store.server.ts"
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
```

```ts title="src/features/agreed/agreed.test.ts"
import { beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { agree, agreedBy, agrees, takeBack } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
const yes = async (owner: string, what: string) =>
  (await db.select({ yes: agrees(db, sql`'user:' || ${owner}::text`, what) }).from(sql`(select 1) one`))[0]!.yes;

test("the first words count until somebody takes it back, and nothing is covered up", async () => {
  await agree(db, "user:ada", "newsletter", "Send me the news.");
  await agree(db, "user:ada", "newsletter", "Küldjétek a híreket.");
  expect([await yes("ada", "newsletter"), await yes("ben", "newsletter"), await yes("ada", "terms:2027-01")]).toEqual([
    true,
    false,
    false,
  ]);
  expect(await agreedBy(db, "user:ada")).toMatchObject([{ words: "Send me the news.", takenBack: null }]);
  expect([await takeBack(db, "user:ada", "newsletter"), await takeBack(db, "user:ada", "newsletter")]).toEqual([
    true,
    false,
  ]);
  expect(await yes("ada", "newsletter")).toBe(false);
  await agree(db, "user:ada", "newsletter", "Send me the letter.");
  expect(await yes("ada", "newsletter")).toBe(true);
  const all = await agreedBy(db, "user:ada");
  expect(all.map(({ words, takenBack }) => [words, takenBack !== null])).toEqual([
    ["Send me the letter.", false],
    ["Send me the news.", true],
  ]);
});
```
