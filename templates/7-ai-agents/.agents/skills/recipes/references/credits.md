# Credits

What somebody has paid for: AI answers, exports, minutes. Limits protect you ([limits.md](limits.md)), and you often need both.

- Taking credits is one statement, so clicks at the same moment can't spend the same one twice.
- Take the credit before the work and give it back when the work fails. The other way round people get it for free.
- Credits that were bought arrive with the webhook of the payment, in its transaction ([webhooks.md](webhooks.md)).

```ts title="src/features/usage/tables.server.ts"
import { sql } from "drizzle-orm";
import { check, integer, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../account/tables.server.ts";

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
import { balances } from "./tables.server.ts";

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
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { give, spend } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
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
