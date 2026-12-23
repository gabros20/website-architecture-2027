# Limits and credits

For everything that costs you money or can be abused: AI answers, mails, exports, your API.

- A limit protects you ("20 a minute"). Credits are what somebody paid for. You often need both.
- Both live in one statement each, so clicks at the same moment can't slip past.
- Take the credit before the work and give it back when the work fails. The other way round people get it for free.
- Credits that were bought arrive with the webhook of the payment, in its transaction ([webhooks.md](webhooks.md)).

```ts title="src/features/usage/tables.server.ts"
import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "../account/tables.server.ts";

export const limits = pgTable("limits", {
  key: text().primaryKey(),
  count: integer().notNull(),
  until: timestamp({ withTimezone: true }).notNull(),
});

export const balances = pgTable(
  "balances",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    credits: integer().notNull(),
  },
  (t) => [check("never_below_zero", sql`${t.credits} >= 0`)],
);
```

```ts title="src/features/usage/store.server.ts"
import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { balances, limits } from "./tables.server.ts";

/** Counts this try and says whether it is still allowed: allow(db, `ask:${userId}`, { most: 20, seconds: 60 }) */
export async function allow(db: Db, key: string, { most, seconds }: { most: number; seconds: number }) {
  const over = sql`${limits.until} <= now()`;
  const until = sql`now() + interval '1 second' * ${seconds}`;
  const [now] = await db
    .insert(limits)
    .values({ key, count: 1, until })
    .onConflictDoUpdate({
      target: limits.key,
      set: {
        count: sql`case when ${over} then 1 else ${limits.count} + 1 end`,
        until: sql`case when ${over} then excluded.until else ${limits.until} end`,
      },
    })
    .returning({ count: limits.count });
  return now!.count <= most;
}

/** Takes credits away, or returns false when there are too few. */
export async function spend(db: Db, userId: string, amount: number) {
  const paid = await db
    .update(balances)
    .set({ credits: sql`${balances.credits} - ${amount}` })
    .where(and(eq(balances.userId, userId), gte(balances.credits, amount)))
    .returning({ left: balances.credits });
  return paid.length === 1;
}

/** Adds credits: bought, given, or back from work that failed. */
export const give = (db: Db, userId: string, amount: number) =>
  db
    .insert(balances)
    .values({ userId, credits: amount })
    .onConflictDoUpdate({ target: balances.userId, set: { credits: sql`${balances.credits} + ${amount}` } });
```

```ts title="src/features/usage/store.test.ts"
import { beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { allow, give, spend } from "./store.server.ts";
import { limits } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

test("a limit holds for clicks at the same moment, and opens again", async () => {
  const limit = { most: 3, seconds: 60 };
  const ask = () => allow(db, "ask:ada", limit);
  expect((await Promise.all(Array.from({ length: 10 }, ask))).filter(Boolean)).toHaveLength(3);
  expect(await allow(db, "ask:ben", limit)).toBe(true);
  await db.update(limits).set({ until: sql`now()` });
  expect(await ask()).toBe(true);
});

test("nobody spends more than they have", async () => {
  expect(await spend(db, "ada", 1)).toBe(false);
  await give(db, "ada", 5);
  const spent = await Promise.all(Array.from({ length: 10 }, () => spend(db, "ada", 2)));
  expect(spent.filter(Boolean)).toHaveLength(2);
  await give(db, "ada", 2);
  expect(await spend(db, "ada", 3)).toBe(true);
});
```

Selling plans or credits? Keep the prices and the subscription at the payment service, and only what the app has to know here: the plan, until when, the credits. Never believe the page a buyer comes back to. Only the webhook says that money arrived.
