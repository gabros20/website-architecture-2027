# Limits for visitors and people

For everything that costs you money or can be abused: forms, mails, AI answers, exports, your API. "20 a minute."

- One statement counts and decides, so clicks at the same moment can't slip past, and it holds across several servers.
- `visitorOf(request)` stands for somebody without an account. The database gets a hash that nobody can turn back into an address.
- The address comes from `X-Forwarded-For`, which the proxies of `deploy/` and Vercel write themselves. With another proxy in front, check that it replaces what a visitor sent.
- What somebody paid for is not a limit but a balance: [access.md](access.md).

## What is in it

| | |
| --- | --- |
| Used by | [ai](ai.md), [booking](booking.md), [forms](forms.md), [ops](ops.md), [public-api](public-api.md), [selling](selling.md) |
| Pages | none |
| Tables | `limits` |
| To call from your code | `allow`, `visitorOf` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/limits/store.test.ts` |

## Where it stops

- The count begins anew when its time is over. So around that moment somebody can do twice as much for a short time.
- Every try is a write in your database. It protects your money and your mailbox. Against a flood of thousands of requests a second take the protection of your host or proxy.
- Many people behind one address, such as a school, share one count.

## Build on it

- **Another limit** is one line at the place that costs something: ``allow(db, `export:${userId}`, { most: 5, seconds: 3600 })``. The key says who shares it.
- **Two at once,** one for the visitor and one for everybody, are two calls. The second one also stops many visitors together.
- **More for people who pay:** ask `may` from [access.md](access.md) first, and choose the number.
- **Keep:** ask before the work, and in one call. Reading first and counting later lets clicks at the same moment through.

## The code

```ts title="src/features/limits/tables.server.ts"
import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const limits = pgTable(
  "limits",
  {
    key: text().primaryKey(),
    count: integer().notNull(),
    until: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.until)],
);
```

```ts title="src/features/limits/store.server.ts"
import { createHmac } from "node:crypto";
import { getIP } from "better-auth/api";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { limits } from "./tables.server.ts";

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

/** Stands for a visitor without an account, for the key of a limit. The address itself is not kept. Null when nobody
 * says where the request came from: then don't count, or all visitors share one limit. */
export function visitorOf(request: Request) {
  const ip = getIP(request, {});
  return ip && createHmac("sha256", env().BETTER_AUTH_SECRET).update(ip).digest("base64url").slice(0, 22);
}
```

```ts title="src/features/limits/keep.server.ts"
import { limits } from "./tables.server.ts";

export const oldLimits = { column: limits.until, days: 1 };
```

```ts title="src/features/limits/store.test.ts"
import { beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { allow, visitorOf } from "./store.server.ts";
import { limits } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});

test("a limit holds for clicks at the same moment, and opens again", async () => {
  const limit = { most: 3, seconds: 60 };
  const ask = () => allow(db, "ask:ada", limit);
  expect((await Promise.all(Array.from({ length: 10 }, ask))).filter(Boolean)).toHaveLength(3);
  expect(await allow(db, "ask:ben", limit)).toBe(true);
  await db.update(limits).set({ until: sql`now()` });
  expect(await ask()).toBe(true);
});

test("a visitor is the same one again, and their address stays out of the database", () => {
  const [ada, again, ben] = ["203.0.113.7", "203.0.113.7", "203.0.113.8"].map((ip) =>
    visitorOf(new Request("https://site.example", { headers: { "x-forwarded-for": ip } })),
  );
  expect(ada).toBe(again);
  expect(ada).not.toBe(ben);
  expect(ada).not.toContain("203.0");
});
```
