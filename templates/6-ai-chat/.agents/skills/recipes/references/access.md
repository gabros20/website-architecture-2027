# Who may use what, until when, and how much of it

A course somebody bought, a plan for a month, 100 pictures, ten seats for a team, a gift that nobody has opened yet, a free trial. This keeps who has a right to something and where it came from. It knows nothing of payments: [selling.md](selling.md) is one way to get a right, and somebody from your staff who says sorry is another. Limits against abuse are [limits.md](limits.md), and you often need both.

Two kinds of rights are enough for everything we tried ([forty formats of selling](https://github.com/gabros20/website-architecture-2027/blob/main/docs/selling.md)): one for a **time**, and one that is **counted**.

- **Every right has a source,** such as `stripe:sub_123`, `trial:<id>` or `staff:anna/sorry`. When a source ends, only what it gave ends. Somebody who bought a course and has it through a plan too keeps it when the plan is over.
- **`give` sets, it doesn't add.** Calling it ten times changes nothing. What a source gave before and no longer gives is over: that is how somebody goes from the large plan to the small one.
- **The owner is a name:** `user:…`, `team:4`, `advert:77`, `everyone`. Ask with `me(user.id)`, or with `me(user.id, "team:4")` for somebody in a team.
- **A code is an owner whose name is a secret.** A gift, a voucher, a purchase without an account, twenty places for a company: give it to `ownerOf(code)`, send the link, and `pass` it on to whoever opens it. It works once, and money that goes back later still finds it.
- **Ask in the query of the content,** and not only on the page: `may(…)` goes into the `where`. A file or a film gets a signed address that ends after some minutes ([uploads.md](uploads.md)).
- **Take credits before the work, and put the work into `spend`:** a job, a row, a right. It runs once for each id, in the same transaction, so a second click on the same thing does nothing. When the work fails later, `giveBack(db, id)` returns them. When a long answer needed fewer, `giveBack(db, id, { used: 3 })` says how many it was, as often as you like.
- **Credits that end first are used first.** Credits for each month are a source for each month: `stripe:sub_123/2027-01`.
- **A credit can become access.** "A film for 48 hours, within 30 days" is one credit, and `spend` gives the 48 hours. Their source begins with the one of the credit, so a refund ends them too.
- **More may be used than there is,** when a team of five changes to three seats. Nobody is thrown out, and nobody new gets in.
- Rows end and are never deleted, so "why did my access stop on Tuesday" has an answer. An account that is deleted leaves its id here, and no name.

```ts
// A page with a lesson. No row: send them to the offer.
const [lesson] = await db.select().from(lessons).where(and(eq(lessons.id, id), may(db, me(user.id), "course:astro")));

// A picture for five credits. `id` comes from the form, so a second click has the same one.
await spend(db, id, `user:${user.id}`, "picture", 5, (tx) => later(tx, "picture", { id, prompt }));

// Two weeks for free, once for each person: the source has their name, and it stays.
const trial = `trial:${user.id}`;
if (!(await known(db, trial))) await give(db, trial, `user:${user.id}`, { access: ["plan:pro"], ends: inTwoWeeks });

// A code of a campaign, a free month for the first 100. `idOf` makes the same id for the same person each time.
await give(db, "campaign:launch", ownerOf("LAUNCH"), { credits: { month: 100 }, ends });
await spend(db, idOf(`launch/${user.id}`), ownerOf(typed), "month", 1, (tx, source) =>
  give(tx, `${source}/${user.id}`, `user:${user.id}`, { access: ["plan:pro"], ends: inAMonth }),
);
```

A typed code can be guessed, so count the tries of each visitor.

**In the chat and the agents** (templates with `src/features/usage/limits.ts`) somebody with `plan:pro` may spend five times as much. The numbers are in that file, count from the next question on, and the page about usage shows them. When the plan ends, the small numbers count again.

`race.test.ts` lets everybody buy, spend, open and cancel at the same moment. It needs a real, empty Postgres: `RACE_URL=postgres://… bun test access/race`. Run it after every change here.

## What is in it

| | |
| --- | --- |
| Used by | [ai](ai.md), [selling](selling.md) |
| Pages | none |
| Tables | `access`, `credits`, `spent`, `taken` |
| To call from your code | `end`, `give`, `giveBack`, `has`, `idOf`, `known`, `left`, `may`, `me`, `newCode`, `ownerOf`, `pass`, `since`, `spend` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/access/access.test.ts`, `src/features/access/race.test.ts`, `src/features/usage/plan.test.ts` |

## Where it stops

- The rows about credits that never end stay as long as the credits, one for each click. For millions of small steps count in larger pieces, such as a minute instead of a word.
- It has no page and no price. `selling` brings both, or you call `give` yourself, for a trial or a sorry.
- Every right is for a time or counted. "The tenth is free" and other rules of a shop belong to whoever takes the money.
- A right that ends is noticed at the next question. A page that is open stays open, and a signed address of a file works until it runs out.
- It opens nothing outside. A room in a chat or a list at another service needs a job of yours that follows `may`.

## Build on it

- **Another right** is a name, such as `course:second`. Nothing has to be registered: `give` it, and ask with `may` in the `where` of the content.
- **Another way to get one,** such as an invoice, an import or a contract, calls `give` with a source of its own. The other sources don't notice.
- **Something else to count** is a word: `spend(db, id, owner, "picture", 1, (tx) => later(tx, "draw", …))`.
- **Keep:** all writing goes through `give`, `end`, `spend`, `giveBack` and `pass`, and each writes to the tables in the order that `store.server.ts` names. After a change in them run `race.test.ts`.

## The code

```ts title="src/features/access/tables.server.ts"
import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

const time = (name: string) => timestamp(name, { withTimezone: true });

/** Rights for a time. A break is two rows, so what was true on a day in the past can still be seen. */
export const access = pgTable(
  "access",
  {
    /** Where it came from: stripe:sub_123, trial:…, staff:anna/sorry. */
    source: text().notNull(),
    /** A name: user:…, team:…, code:…, everyone. */
    owner: text().notNull(),
    what: text().notNull(),
    starts: time("starts").defaultNow().notNull(),
    /** Null: for good. */
    ends: time("ends"),
    /** Why it ended before its time. */
    why: text(),
  },
  (t) => [primaryKey({ columns: [t.source, t.what, t.starts] }), index().on(t.owner, t.what)],
);

/** Rights that are counted. `used` can be more than `amount`, after somebody changed to a smaller plan. */
export const credits = pgTable(
  "credits",
  {
    source: text().notNull(),
    owner: text().notNull(),
    kind: text().notNull(),
    amount: integer().notNull(),
    used: integer().default(0).notNull(),
    starts: time("starts").defaultNow().notNull(),
    ends: time("ends"),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.kind] }),
    index().on(t.owner, t.kind),
    check("credits_count", sql`${t.amount} >= 0 and ${t.used} >= 0`),
  ],
);

/** Everything that credits were taken for, once each. So a second click takes nothing, whatever it names. */
export const spent = pgTable("spent", { id: uuid().primaryKey(), kind: text().notNull(), createdAt: created });

/** Where they were taken from, so that they can go back there. */
export const taken = pgTable(
  "taken",
  {
    id: uuid()
      .notNull()
      .references(() => spent.id, { onDelete: "cascade" }),
    source: text().notNull(),
    amount: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.id, t.source] }), check("taken_something", sql`${t.amount} > 0`)],
);
```

```ts title="src/features/access/store.server.ts"
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull, lte, min, notInArray, or, type SQL, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { access, credits, spent, taken } from "./tables.server.ts";

// Whoever writes to several of these tables goes in this order, or two could wait for each other: the source, `spent`,
// `credits`, `access`.

export interface Gives {
  access?: readonly string[];
  credits?: Readonly<Record<string, number>>;
  /** Without it, from now on. */
  starts?: Date;
  /** Null: for good. */
  ends?: Date | null;
}
const now = sql`now()`;

/** The names under which somebody may own something: themselves, their teams, everyone. */
export const me = (userId: string, ...more: string[]) => [`user:${userId}`, ...more, "everyone"];

const hash = (text: string) => createHash("sha256").update(text).digest();
/** A secret for a link. Keep `ownerOf(code)`: whoever can read the database can't open it. */
export const newCode = () => randomBytes(16).toString("base64url");
export const ownerOf = (code: string) => `code:${hash(code).toString("base64url")}`;
/** An id for `spend` that is the same for the same words. */
export const idOf = (text: string) =>
  hash(text)
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-$3-$4-$5");

/** One change of a source at a time, also when it is new and there is no row to lock yet. */
const alone = (tx: Db, source: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${source}, 0))`);

/** Whether this source has ever given something. */
export const known = async (db: Db, source: string) =>
  (await db.$count(access, eq(access.source, source))) + (await db.$count(credits, eq(credits.source, source))) > 0;

/** Sets what a source gives from now on. `owner` counts the first time: whoever was handed it since then keeps it. */
export const give = (db: Db, source: string, owner: string, gives: Gives) =>
  db.transaction(async (tx) => {
    await alone(tx, source);
    const { starts, ends = null } = gives;
    const over = ends !== null && ends.getTime() <= Date.now();
    const [whats, kinds] = over ? [[], {}] : [[...(gives.access ?? [])], gives.credits ?? {}];
    const [had] = await tx
      .select({ owner: access.owner })
      .from(access)
      .where(eq(access.source, source))
      .union(tx.select({ owner: credits.owner }).from(credits).where(eq(credits.source, source)))
      .limit(1);
    const mine = had?.owner ?? owner;
    const open = and(eq(access.source, source), or(isNull(access.ends), gt(access.ends, now)));
    await tx
      .update(credits)
      .set({ amount: sql`least(${credits.amount}, ${credits.used})`, ends: now })
      .where(and(eq(credits.source, source), notInArray(credits.kind, Object.keys(kinds))));
    for (const [kind, amount] of Object.entries(kinds))
      await tx
        .insert(credits)
        .values({ source, owner: mine, kind, amount, ends, ...(starts && { starts }) })
        .onConflictDoUpdate({ target: [credits.source, credits.kind], set: { amount, ends } });
    await tx
      .update(access)
      .set({ ends: now, why: "No longer part of it" })
      .where(and(open, notInArray(access.what, whats)));
    for (const what of whats) {
      const kept = await tx
        .update(access)
        .set({ ends, why: null })
        .where(and(open, eq(access.what, what)))
        .returning({ what: access.what });
      if (!kept.length)
        await tx
          .insert(access)
          .values({ source, owner: mine, what, ends, ...(starts && { starts }) })
          .onConflictDoUpdate({ target: [access.source, access.what, access.starts], set: { ends, why: null } });
    }
  });

/** From now on a source gives nothing, and neither does what came out of it. With `undo` it is as if it had never been:
 * for money that went back. */
export const end = (db: Db, source: string, why: string, { undo = false } = {}) =>
  db.transaction(async (tx) => {
    await alone(tx, source);
    const under = (column: typeof access.source | typeof credits.source) =>
      or(eq(column, source), sql`starts_with(${column}, ${`${source}/`})`);
    // First the credits. Whoever is spending them now has them locked, and what comes out of them is there afterwards.
    await tx
      .update(credits)
      .set({ amount: sql`least(${credits.amount}, ${credits.used})`, ends: now })
      .where(under(credits.source));
    await tx
      .update(access)
      .set({ ends: undo ? access.starts : sql`greatest(${access.starts}, now())`, why })
      .where(and(under(access.source), undo ? undefined : or(isNull(access.ends), gt(access.ends, now))));
  });

const whose = (owners: string[], what: string | SQL, at?: Date) =>
  and(
    inArray(access.owner, owners),
    eq(access.what, what),
    lte(access.starts, at ?? now),
    or(isNull(access.ends), gt(access.ends, at ?? now)),
  );

/** For the `where` of a query: whether one of these names may use it. `at` is a day in the past, such as the one an
 * issue came out. */
export const may = (db: Db, owners: string[], what: string | SQL, at?: Date) =>
  sql<boolean>`exists ${db
    .select({ one: sql`1` })
    .from(access)
    .where(whose(owners, what, at))}`;

/** The same as an answer, for a page or a limit. */
export const has = async (db: Db, owners: string[], what: string, at?: Date) =>
  (await db.$count(access, whose(owners, what, at))) > 0;

/** Since when somebody may use it, for lessons that open one after the other. Null: not at all. */
export const since = async (db: Db, owners: string[], what: string) =>
  (
    await db
      .select({ at: min(access.starts) })
      .from(access)
      .where(whose(owners, what))
  )[0]!.at;

const mineNow = (owner: string, kind: string) =>
  and(
    eq(credits.owner, owner),
    eq(credits.kind, kind),
    lte(credits.starts, now),
    or(isNull(credits.ends), gt(credits.ends, now)),
  );

export async function left(db: Db, owner: string, kind: string) {
  const [sum] = await db
    .select({ left: sql<number>`coalesce(sum(${credits.amount} - ${credits.used}), 0)::int` })
    .from(credits)
    .where(mineNow(owner, kind));
  return sum!.left;
}

/** Takes credits, and does the work that they are for in the same step: a job, a row, a right. `work` gets the source
 * they came from. It runs once for each id, so a second click does nothing. When there are too few credits it throws,
 * and nothing has changed. Null: the work isn't in this database. The answer says whether this was the first time. */
export const spend = (
  db: Db,
  id: string,
  owner: string,
  kind: string,
  amount: number,
  work: ((tx: Db, source: string) => Promise<unknown>) | null,
) =>
  db.transaction(async (tx) => {
    if (!Number.isSafeInteger(amount) || amount < 1) throw new Error(`Not a number of credits: ${amount}`);
    // The same id at the same moment waits here, even when it asks for something else.
    if (!(await tx.insert(spent).values({ id, kind }).onConflictDoNothing().returning()).length) return false;
    const rows = await tx
      .select()
      .from(credits)
      .where(mineNow(owner, kind))
      .orderBy(sql`${credits.ends} nulls last`, credits.source)
      .for("update");
    // A source with less than nothing counts too, or a team with too many people could add one more.
    if (rows.reduce((sum, row) => sum + row.amount - row.used, 0) < amount) throw new Expected("credits");
    let open = amount;
    let from: string | undefined;
    for (const { source, amount: all, used } of rows) {
      const some = Math.min(open, all - used);
      if (some <= 0) continue;
      await tx
        .update(credits)
        .set({ used: used + some })
        .where(and(eq(credits.source, source), eq(credits.kind, kind)));
      await tx.insert(taken).values({ id, source, amount: some });
      from ??= source;
      open -= some;
    }
    await work?.(tx, from!);
    return true;
  });

/** Gives credits back to where they came from. `used` is how many were needed in the end, so saying it twice changes
 * nothing. Without it, all of them: then it is as if nobody had clicked, and the same id may try again. */
export const giveBack = (db: Db, id: string, { used = 0 } = {}) =>
  db.transaction(async (tx) => {
    if (!Number.isSafeInteger(used) || used < 0) throw new Error(`Not a number of credits: ${used}`);
    const [one] = await tx.select().from(spent).where(eq(spent.id, id)).for("update");
    if (!one) return;
    const rows = await tx
      .select()
      .from(taken)
      .where(eq(taken.id, id))
      .orderBy(sql`${taken.source} desc`);
    let open = rows.reduce((sum, { amount }) => sum + amount, 0) - used;
    for (const { source, amount } of rows) {
      const some = Math.min(open, amount);
      if (some <= 0) break;
      await tx
        .update(credits)
        .set({ used: sql`${credits.used} - ${some}` })
        .where(and(eq(credits.source, source), eq(credits.kind, one.kind)));
      const mine = and(eq(taken.id, id), eq(taken.source, source));
      if (some === amount) await tx.delete(taken).where(mine);
      else
        await tx
          .update(taken)
          .set({ amount: amount - some })
          .where(mine);
      open -= some;
    }
    if (!used) await tx.delete(spent).where(eq(spent.id, id));
  });

/** Hands everything that one name owns to another, for whoever opens a link: pass(tx, ownerOf(code), `user:${id}`).
 * False: there is nothing, or somebody was faster. */
export const pass = (db: Db, from: string, to: string) =>
  db.transaction(async (tx) => {
    const sources = await tx
      .select({ source: access.source })
      .from(access)
      .where(eq(access.owner, from))
      .union(tx.select({ source: credits.source }).from(credits).where(eq(credits.owner, from)));
    // `give` waits for these, or it could write the old name once more.
    for (const { source } of sources.toSorted((a, b) => (a.source < b.source ? -1 : 1))) await alone(tx, source);
    const some = await tx
      .update(credits)
      .set({ owner: to })
      .where(eq(credits.owner, from))
      .returning({ to: credits.owner });
    const more = await tx
      .update(access)
      .set({ owner: to })
      .where(eq(access.owner, from))
      .returning({ to: access.owner });
    return some.length + more.length > 0;
  });
```

```ts title="src/features/access/keep.server.ts"
import { sql } from "drizzle-orm";
import { credits, spent, taken } from "./tables.server.ts";

/** Which click took how many. It stays while its credits can still go back, such as a seat in a team after a year. */
export const oldSpent = {
  column: spent.createdAt,
  days: 90,
  only: sql`not exists (select 1 from ${taken} join ${credits} on ${credits.source} = ${taken.source}
    where ${taken.id} = ${spent.id} and ${credits.kind} = ${spent.kind}
    and (${credits.ends} is null or ${credits.ends} > now() - interval '90 days'))`,
};
```

```ts into="src/words/en.ts" after="  problems: {"
    credits: "You don't have enough credits for this.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    credits: "Ehhez nincs elég kredited.",
```

```ts title="src/features/access/access.test.ts"
import { beforeAll, beforeEach, expect, test } from "bun:test";
import { and, eq, lt, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { oldSpent } from "./keep.server.ts";
import {
  end,
  give,
  giveBack,
  has,
  idOf,
  known,
  left,
  may,
  me,
  newCode,
  ownerOf,
  pass,
  since,
  spend,
} from "./store.server.ts";
import { access, credits, spent } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  for (const table of [access, credits, spent]) await db.delete(table);
});
const [ada, ben] = ["user:ada", "user:ben"];
const id = () => crypto.randomUUID();
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
/** As if so many days had gone by. */
async function go(n: number) {
  const back = sql`interval '1 day' * ${n}`;
  await db.update(access).set({ starts: sql`${access.starts} - ${back}`, ends: sql`${access.ends} - ${back}` });
  await db.update(credits).set({ starts: sql`${credits.starts} - ${back}`, ends: sql`${credits.ends} - ${back}` });
  await db.update(spent).set({ createdAt: sql`${spent.createdAt} - ${back}` });
}
const can = (who: string, what: string, at?: Date) => has(db, [who], what, at);

test("something bought once stays for good, also when the news of it comes twice", async () => {
  for (let n = 0; n < 2; n++) await give(db, "stripe:cs_1", ada, { access: ["course:astro"] });
  await go(900);
  expect([await can(ada, "course:astro"), await can(ben, "course:astro")]).toEqual([true, false]);
  expect(await db.$count(access)).toBe(1);
  const query = db.select({ yes: may(db, me("ada"), sql`${"course:"} || ${"astro"}`) }).from(sql`(select 1) one`);
  expect(await query).toEqual([{ yes: true }]);
});

test("money that goes back ends what this purchase gave, and nothing else", async () => {
  await give(db, "stripe:cs_1", ada, { access: ["course:astro"] });
  await give(db, "stripe:cs_2", ada, { access: ["course:astro", "course:css"], credits: { picture: 10 } });
  await go(3);
  for (let n = 0; n < 2; n++) await end(db, "stripe:cs_2", "Refunded", { undo: true });
  expect([await can(ada, "course:astro"), await can(ada, "course:css")]).toEqual([true, false]);
  expect(await can(ada, "course:css", days(-1))).toBe(false);
  expect(await left(db, ada, "picture")).toBe(0);
});

test("a membership ends when nobody pays, and a break stays visible", async () => {
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(33) });
  await go(30);
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(33) });
  await go(34);
  expect(await can(ada, "plan:member")).toBe(false);
  await go(10);
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(33) });
  // 74 days after the beginning. The issue of day 70 came out in the break.
  await go(1);
  expect([
    await can(ada, "plan:member"),
    await can(ada, "plan:member", days(-5)),
    await can(ada, "plan:member", days(-20)),
  ]).toEqual([true, false, true]);
  expect(await db.$count(access)).toBe(2);
});

test("the card fails, access ends, and a week later it is paid again", async () => {
  await give(db, "stripe:sub_1", ada, { access: ["plan:pro"], ends: days(33) });
  await go(5);
  await end(db, "stripe:sub_1", "Not paid");
  expect(await can(ada, "plan:pro")).toBe(false);
  expect(await can(ada, "plan:pro", days(-2))).toBe(true);
  await go(7);
  // The same news a week later doesn't make the time in between theirs.
  await end(db, "stripe:sub_1", "Not paid");
  expect(await can(ada, "plan:pro", days(-3))).toBe(false);
  await give(db, "stripe:sub_1", ada, { access: ["plan:pro"], ends: days(33) });
  expect(await can(ada, "plan:pro")).toBe(true);
  // An end in the past gives nothing, however often it is said.
  for (let n = 0; n < 3; n++) await give(db, "stripe:sub_1", ada, { access: ["plan:pro"], ends: days(-1) });
  expect([await can(ada, "plan:pro"), await db.$count(access)]).toEqual([false, 2]);
});

test("after a change to the small plan, the large one is over", async () => {
  await give(db, "stripe:sub_1", ada, {
    access: ["plan:pro", "plan:member"],
    credits: { picture: 50 },
    ends: days(33),
  });
  const picture = id();
  await spend(db, picture, ada, "picture", 5, null);
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(63) });
  expect([await can(ada, "plan:pro"), await can(ada, "plan:member")]).toEqual([false, true]);
  await giveBack(db, picture);
  expect(await left(db, ada, "picture")).toBe(0);
});

test("paid now and open later, and it never opens when the money went back before", async () => {
  for (const source of ["stripe:cs_1", "stripe:cs_2"])
    for (let n = 0; n < 2; n++)
      await give(db, source, source === "stripe:cs_1" ? ada : ben, { access: ["course:astro"], starts: days(40) });
  expect([await db.$count(access), await can(ada, "course:astro")]).toEqual([2, false]);
  await end(db, "stripe:cs_2", "Refunded", { undo: true });
  await go(41);
  expect([await can(ada, "course:astro"), await can(ben, "course:astro")]).toEqual([true, false]);
});

test("each person has a calendar of their own for lessons that open one after the other", async () => {
  await give(db, "stripe:cs_1", ada, { access: ["course:astro"] });
  await go(10);
  await give(db, "stripe:cs_2", ben, { access: ["course:astro"] });
  const age = async (who: string) =>
    Math.round((Date.now() - (await since(db, [who], "course:astro"))!.getTime()) / 86_400_000);
  expect([await age(ada), await age(ben)]).toEqual([10, 0]);
  expect(await since(db, ["user:eve"], "course:astro")).toBeNull();
});

test("credits that end first go first, a second click takes nothing, and a failed picture costs nothing", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { picture: 100 } });
  await give(db, "stripe:sub_1/2027-01", ada, { credits: { picture: 20 }, ends: days(30) });
  const one = id();
  expect(await spend(db, one, ada, "picture", 25, null)).toBe(true);
  expect(await spend(db, one, ada, "picture", 25, null)).toBe(false);
  expect(await left(db, ada, "picture")).toBe(95);
  for (let n = 0; n < 2; n++) await giveBack(db, one);
  expect(await left(db, ada, "picture")).toBe(120);
  await spend(db, id(), ada, "picture", 15, null);
  await go(31);
  expect(await left(db, ada, "picture")).toBe(100);
  await expect(spend(db, id(), ada, "picture", 101, null)).rejects.toThrow("credits");
  expect(await left(db, ada, "picture")).toBe(100);
});

test("a long answer gives back what it didn't need, and nobody makes credits out of nothing", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { minute: 10 } });
  const call = id();
  await spend(db, call, ada, "minute", 8, null);
  // Three were needed. The news of it can come twice.
  for (let n = 0; n < 2; n++) await giveBack(db, call, { used: 3 });
  expect(await left(db, ada, "minute")).toBe(7);
  // More than there were isn't taken afterwards.
  await giveBack(db, call, { used: 9 });
  expect(await left(db, ada, "minute")).toBe(7);
  for (const amount of [-5, 0, 0.5, NaN, Infinity])
    await expect(spend(db, id(), ada, "minute", amount, null)).rejects.toThrow("Not a number");
  for (const used of [-5, 0.5, NaN, Infinity])
    await expect(giveBack(db, call, { used })).rejects.toThrow("Not a number");
  // It was all for nothing, and may be tried again.
  await giveBack(db, call);
  expect(await left(db, ada, "minute")).toBe(10);
  expect(await spend(db, call, ada, "minute", 1, null)).toBe(true);
});

test("one id is one click, whatever else it names, and its work happens once", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { picture: 5, film: 5 } });
  await give(db, "stripe:cs_2", ben, { credits: { picture: 5 } });
  const [one, done] = [id(), [] as string[]];
  const work = (_: Db, source: string) => Promise.resolve(done.push(source));
  expect(await spend(db, one, ada, "picture", 2, work)).toBe(true);
  expect([await spend(db, one, ada, "film", 1, work), await spend(db, one, ben, "picture", 1, work)]).toEqual([
    false,
    false,
  ]);
  expect([done, await left(db, ada, "film"), await left(db, ben, "picture")]).toEqual([["stripe:cs_1"], 5, 5]);
});

test("credits for tomorrow can't be spent today", async () => {
  await give(db, "stripe:sub_1/2", ada, { credits: { picture: 5 }, starts: days(1), ends: days(31) });
  expect(await left(db, ada, "picture")).toBe(0);
  await expect(spend(db, id(), ada, "picture", 1, null)).rejects.toThrow("credits");
  await go(2);
  expect(await left(db, ada, "picture")).toBe(5);
});

test("a seat can be given back after a year, and what can't come back is forgotten", async () => {
  const [seat, picture] = [id(), id()];
  await give(db, "stripe:sub_1", "team:4", { credits: { seat: 1 }, ends: days(30) });
  await give(db, "stripe:sub_1/2027-01", "team:4", { credits: { picture: 1 }, ends: days(30) });
  await spend(db, seat, "team:4", "seat", 1, null);
  await spend(db, picture, "team:4", "picture", 1, null);
  const rows = async () => {
    const old = lt(oldSpent.column, sql`now() - interval '1 day' * ${oldSpent.days}`);
    await db.delete(spent).where(and(old, oldSpent.only));
    return (await db.select({ id: spent.id }).from(spent)).map((row) => row.id).toSorted();
  };
  await go(100);
  expect(await rows()).toHaveLength(2);
  await give(db, "stripe:sub_1", "team:4", { credits: { seat: 1 }, ends: days(30) });
  await go(265);
  await give(db, "stripe:sub_1", "team:4", { credits: { seat: 1 }, ends: days(30) });
  expect(await rows()).toEqual([seat]);
  await giveBack(db, seat);
  expect(await left(db, "team:4", "seat")).toBe(1);
});

test("a film to rent: 48 hours from the first look, and what the shop says every day doesn't end it", async () => {
  const bought = { credits: { "rent:film": 1 }, ends: days(30) };
  await give(db, "stripe:cs_1", ada, bought);
  const play = () =>
    spend(db, id(), ada, "rent:film", 1, (tx, source) =>
      give(tx, `${source}/film:7`, ada, { access: ["film:7"], ends: days(2) }),
    );
  await go(20);
  await play();
  await expect(play()).rejects.toThrow("credits");
  await give(db, "stripe:cs_1", ada, { ...bought, ends: days(10) });
  expect(await can(ada, "film:7")).toBe(true);
  await end(db, "stripe:cs_1", "Refunded", { undo: true });
  expect(await can(ada, "film:7")).toBe(false);
  // Another purchase whose name begins the same has nothing to do with it.
  await give(db, "stripe:cs_10", ben, { access: ["film:7"] });
  await end(db, "stripe:cs_1", "Refunded", { undo: true });
  expect(await can(ben, "film:7")).toBe(true);
});

test("a gift belongs to a code until somebody opens it, and money that goes back still finds it", async () => {
  const code = newCode();
  await give(db, "stripe:cs_1", ownerOf(code), { access: ["course:astro"], credits: { picture: 10 } });
  expect(JSON.stringify(await db.select().from(access))).not.toContain(code);
  expect(await pass(db, ownerOf("wrong"), ben)).toBe(false);
  expect(await pass(db, ownerOf(code), ben)).toBe(true);
  expect(await pass(db, ownerOf(code), ada)).toBe(false);
  // The next news about it still names the code.
  await give(db, "stripe:cs_1", ownerOf(code), { access: ["course:astro", "course:css"], credits: { picture: 10 } });
  expect([await can(ben, "course:astro"), await can(ben, "course:css"), await left(db, ben, "picture")]).toEqual([
    true,
    true,
    10,
  ]);
  await end(db, "stripe:cs_1", "Refunded", { undo: true });
  expect(await can(ben, "course:astro")).toBe(false);
});

test("a subscription as a gift comes back after a break to the one who opened it", async () => {
  const owner = ownerOf(newCode());
  await give(db, "stripe:sub_1", owner, { access: ["plan:member"], ends: days(30) });
  await pass(db, owner, ben);
  await go(60);
  await give(db, "stripe:sub_1", owner, { access: ["plan:member"], ends: days(30) });
  expect(await can(ben, "plan:member")).toBe(true);
});

test("a code of a campaign: a free month, for as many as you say and once for each person", async () => {
  await give(db, "campaign:launch", ownerOf("LAUNCH"), { credits: { month: 2 }, ends: days(30) });
  const redeem = (who: string) =>
    spend(db, idOf(`launch/${who}`), ownerOf("LAUNCH"), "month", 1, (tx, source) =>
      give(tx, `${source}/${who}`, `user:${who}`, { access: ["plan:pro"], ends: days(31) }),
    );
  expect([await redeem("ada"), await redeem("ada"), await redeem("ben")]).toEqual([true, false, true]);
  await expect(redeem("eve")).rejects.toThrow("credits");
  expect([await can(ada, "plan:pro"), await can("user:eve", "plan:pro")]).toEqual([true, false]);
});

test("seats of a team: with fewer seats than people nobody is thrown out, and nobody new gets in", async () => {
  const plan = (seat: number) =>
    give(db, "stripe:sub_1", "team:4", { access: ["plan:team"], credits: { seat }, ends: days(33) });
  await plan(5);
  const seats = Array.from({ length: 5 }, id);
  for (const seat of seats) await spend(db, seat, "team:4", "seat", 1, null);
  expect(await has(db, me("ada", "team:4"), "plan:team")).toBe(true);
  await plan(3);
  await give(db, "staff:anna/extra", "team:4", { credits: { seat: 1 } });
  expect(await left(db, "team:4", "seat")).toBe(-1);
  await expect(spend(db, id(), "team:4", "seat", 1, null)).rejects.toThrow("credits");
  for (const seat of seats.slice(0, 2)) await giveBack(db, seat);
  await spend(db, id(), "team:4", "seat", 1, null);
  expect(await left(db, "team:4", "seat")).toBe(0);
});

test("an advert for 30 days, a weekend that is open for everyone, and a trial that nobody gets twice", async () => {
  await give(db, "stripe:cs_1", "advert:77", { access: ["listed"], ends: days(30) });
  await give(db, "staff:anna/open", "everyone", { access: ["plan:member"], ends: days(2) });
  await give(db, "trial:ada", ada, { access: ["plan:pro"], ends: days(14) });
  expect([await has(db, me("eve"), "plan:member"), await known(db, "trial:ada"), await known(db, "trial:ben")]).toEqual(
    [true, true, false],
  );
  await go(20);
  expect([
    await can("advert:77", "listed"),
    await has(db, me("eve"), "plan:member"),
    await can(ada, "plan:pro"),
  ]).toEqual([true, false, false]);
  expect(await known(db, "trial:ada")).toBe(true);
});

test("when the work fails in the same step, the credits are still there", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { picture: 5 } });
  const work = db.transaction(async (tx) => {
    await spend(tx, id(), ada, "picture", 5, null);
    throw new Error("no");
  });
  await expect(work).rejects.toThrow("no");
  expect([await left(db, ada, "picture"), await db.$count(spent, eq(spent.kind, "picture"))]).toEqual([5, 0]);
});
```

```ts into="src/features/usage/limits.ts" after='import type { Db } from "../../server/db.server.ts";' when="src/features/usage/limits.ts"
import { has, me } from "../access/store.server.ts";
```

```ts into="src/features/usage/limits.ts" before=" function limitsOf(" when="src/features/usage/limits.ts"
 async
```

```ts into="src/features/usage/limits.ts" after="function limitsOf(db: Db, userId: string): Promise<Limit[]> {" when="src/features/usage/limits.ts"
  if (await has(db, me(userId), "plan:pro")) return person(userId, 5, 25);
```

```ts title="src/features/usage/plan.test.ts" when="src/features/usage/limits.ts"
import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { end, give } from "../access/store.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "./cost.ts";
import { limitsOf } from "./limits.ts";
import { hold, settle } from "./store.server.ts";

test("a plan raises the limits at once, and only for whoever has it", async () => {
  const db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const most = async (id: string) => (await limitsOf(db, id)).map((limit) => limit.most / DOLLAR);
  const ask = async (dollars: number) => hold(db, "ada", await limitsOf(db, "ada"), dollars * DOLLAR);
  const first = await ask(1);
  if (first.ok) await db.transaction((tx) => settle(tx, first.id, DOLLAR));
  expect([first.ok, (await ask(1)).ok]).toEqual([true, false]);
  await give(db, "staff:anna", "user:ada", { access: ["plan:pro"] });
  expect([await most("ada"), await most("ben")]).toEqual([
    [5, 25, 50],
    [1, 5, 50],
  ]);
  // What was spent before still counts.
  expect([(await ask(4)).ok, (await ask(1)).ok]).toEqual([true, false]);
  await end(db, "staff:anna", "over");
  expect(await most("ada")).toEqual([1, 5, 50]);
});
```

```ts title="src/features/access/race.test.ts"
// Everybody at once. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test access/race. Run it after a change in this folder.
import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { end, give, giveBack, has, left, ownerOf, pass, spend } from "./store.server.ts";
import { access } from "./tables.server.ts";

const url = process.env.RACE_URL;
const some = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const later = (days: number) => new Date(Date.now() + days * 86_400_000);

test.skipIf(!url)(
  "nothing is given or spent twice, and nobody waits for ever",
  async () => {
    const client = postgres(url!, { max: 40, onnotice: () => {} });
    const db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    const run = crypto.randomUUID().slice(0, 8);

    // The first news of a purchase, ten times.
    const first = { access: ["course:astro"], credits: { picture: 50 } };
    await Promise.all(Array.from({ length: 10 }, () => give(db, `${run}:a`, `user:${run}`, first)));
    expect(await db.$count(access, sql`${access.source} = ${`${run}:a`}`)).toBe(1);
    // 30 clicks for three credits each, on 57.
    await give(db, `${run}:b`, `user:${run}`, { credits: { picture: 7 }, ends: later(1) });
    const clicks = Array.from({ length: 30 }, () => spend(db, crypto.randomUUID(), `user:${run}`, "picture", 3, null));
    const said = await Promise.allSettled(clicks);
    expect(said.filter((one) => one.status === "fulfilled")).toHaveLength(19);
    expect(await left(db, `user:${run}`, "picture")).toBe(0);
    // Ten clicks with the same id.
    await give(db, `${run}:c`, `user:${run}`, { credits: { film: 9 } });
    const same = crypto.randomUUID();
    const again = await Promise.all(Array.from({ length: 10 }, () => spend(db, same, `user:${run}`, "film", 2, null)));
    expect(again.filter(Boolean)).toHaveLength(1);
    // The same id at once for two things, from two owners. Each time one of them wins.
    await give(db, `${run}:e`, `user:${run}`, { credits: { a: 50, b: 50 } });
    await give(db, `${run}:f`, `user:${run}x`, { credits: { a: 50 } });
    for (let n = 0; n < 20; n++) {
      const one = crypto.randomUUID();
      const both = [
        spend(db, one, `user:${run}`, "a", 1, null),
        spend(db, one, `user:${run}`, "b", 1, null),
        spend(db, one, `user:${run}x`, "a", 1, null),
      ];
      expect((await Promise.all(both)).filter(Boolean)).toHaveLength(1);
    }
    // Money goes back while somebody takes something out of what it paid for. Either there was nothing left to take, or
    // it ends as well.
    for (let n = 0; n < 20; n++) {
      const source = `${run}:g${n}`;
      await give(db, source, `user:${source}`, { credits: { rent: 1 } });
      const rent = spend(db, crypto.randomUUID(), `user:${source}`, "rent", 1, async (tx, from) => {
        await tx.execute(sql`select pg_sleep(0.02)`);
        await give(tx, `${from}/film`, `user:${source}`, { access: ["film"], ends: later(2) });
      });
      await Promise.allSettled([rent, Bun.sleep(5 * (n % 5)).then(() => end(db, source, "Refunded", { undo: true }))]);
      expect(await has(db, [`user:${source}`], "film")).toBe(false);
    }
    // Ten people open the same gift.
    await give(db, `${run}:d`, ownerOf(run), first);
    const opened = await Promise.all(Array.from({ length: 10 }, (_, n) => pass(db, ownerOf(run), `user:${run}${n}`)));
    expect(opened.filter(Boolean)).toHaveLength(1);

    // Then everything together, on a few sources and owners.
    const [sources, names, ids, odd] = [
      Array.from({ length: 12 }, (_, n) => `${run}:s${n}`),
      Array.from({ length: 6 }, (_, n) => `user:${run}-${n}`),
      Array.from({ length: 80 }, () => crypto.randomUUID()),
      [] as string[],
    ];
    const visitor = async () => {
      for (let n = 0; n < 40; n++) {
        const [source, name, dice] = [some(sources), some(names), Math.random()];
        const change =
          dice < 0.4
            ? give(db, source, name, {
                access: ["a", "b"].filter(() => Math.random() < 0.7),
                credits: Math.random() < 0.8 ? { picture: 20, film: 5 } : {},
                ends: some([null, later(1), later(30)]),
              })
            : dice < 0.7
              ? spend(db, some(ids), name, some(["picture", "film"]), some([1, 3, 8]), null)
              : dice < 0.85
                ? giveBack(db, some(ids), { used: some([0, 1, 2]) })
                : dice < 0.95
                  ? pass(db, name, some(names))
                  : end(db, source, "no", { undo: Math.random() < 0.5 });
        await change.catch((error: Error) => {
          const reason = String((error.cause as Error | undefined) ?? error);
          // Two who hand over to each other at the same moment: Postgres stops one of them, and it can try again.
          if (error.message !== "credits" && !reason.includes("deadlock")) odd.push(reason);
        });
      }
    };
    await Promise.all(Array.from({ length: 40 }, visitor));
    expect(odd).toEqual([]);
    const twice = await db.execute(sql`select 1 from access where ends is null or ends > now()
    group by source, what having count(*) > 1`);
    expect(twice).toHaveLength(0);
    const wrong = await db.execute(sql`select 1 from credits c where used <>
    (select coalesce(sum(t.amount), 0) from taken t join spent s using (id) where t.source = c.source and s.kind = c.kind)`);
    expect(wrong).toHaveLength(0);
    await client.end();
  },
  60_000,
);
```
