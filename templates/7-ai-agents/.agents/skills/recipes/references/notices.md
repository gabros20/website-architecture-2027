# Notices, and pages that update themselves

The bell in the header: "Ben answered your question". The same small helper keeps any other page up to date.

- Store what happened, not the sentence. The person may read it in another language, and the sentence may change.
- Write the notice in the transaction of the change, so there is never one without the other.
- "Mark as read" covers what the person saw. What arrived a second later stays new.
- Asking every 20 seconds while somebody looks at the page is enough for most products, and works on every host. It stops in a hidden tab.
- Also by mail? Let a job ([jobs.md](jobs.md)) look for notices that are still unread after an hour, and send one mail for all of them.

## What is in it

| | |
| --- | --- |
| Pages | none |
| Tables | `notices` |
| To call from your code | `markRead`, `noticesOf`, `notify`, `unread` |
| Tests | `src/features/notices/store.test.ts`, `src/lib/while-visible.test.ts` |

## Where it stops

- The bell is yours. Here are the table, the queries and the helper that asks again.
- It shows the last 30 and counts up to 100.
- Nothing deletes old ones. With [jobs.md](jobs.md) add `{ column: notices.createdAt, days: 90 }` in a `keep.server.ts` of this folder.
- It reaches nobody who isn't on the site. There is no push message and no mail.
- For a chat, or several people in one document, twenty seconds is too slow. Then you need a connection that stays open: a service for it (Ably, Pusher, Liveblocks), or your own server with server-sent events. Send only "something changed" over it and load the data the usual way, so the rights are still checked in one place.

## Build on it

- **Another kind of news** is a line in the type `Notice` and a sentence in every words file. Then `notify(tx, ids, { kind: … })` in the transaction of the change.
- **By mail too:** a job that looks for what is unread after an hour, and sends one mail for all of it.
- **Any page that should stay fresh** uses `whileVisible`, also without the bell.
- **Keep:** the kind and the names are stored, and never the sentence.

## The code

```ts title="src/features/notices/tables.server.ts"
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

/** What can happen, with what its sentence needs. Add yours here, and a sentence for it in every language. */
export type Notice = { kind: "invited"; team: string } | { kind: "answered"; by: string; question: string };

export const notices = pgTable(
  "notices",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    what: jsonb().$type<Notice>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created,
  },
  (t) => [index().on(t.userId, t.createdAt)],
);
```

```ts title="src/features/notices/store.server.ts"
import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { type Notice, notices } from "./tables.server.ts";

/** Call it with the transaction of the change. Leave out whoever made the change: people know what they did. */
export async function notify(tx: Db, userIds: string[], what: Notice) {
  if (userIds.length > 0) await tx.insert(notices).values(userIds.map((userId) => ({ userId, what })));
}

/** The number on the bell. It stops counting at 100, so it stays fast for somebody who never looks. */
export async function unread(db: Db, userId: string) {
  const some = db
    .select({ id: notices.id })
    .from(notices)
    .where(and(eq(notices.userId, userId), isNull(notices.readAt)))
    .limit(100);
  return db.$count(some.as("some"));
}

export const noticesOf = (db: Db, userId: string) =>
  db
    .select({ id: notices.id, what: notices.what, readAt: notices.readAt, createdAt: notices.createdAt })
    .from(notices)
    .where(eq(notices.userId, userId))
    .orderBy(desc(notices.createdAt), desc(notices.id))
    .limit(30);

/** Marks everything up to `newest` as read, the first notice the person was looking at. */
export async function markRead(db: Db, userId: string, newest: string) {
  const seen = db
    .select({ at: notices.createdAt })
    .from(notices)
    .where(and(eq(notices.id, newest), eq(notices.userId, userId)));
  await db
    .update(notices)
    .set({ readAt: sql`now()` })
    .where(and(eq(notices.userId, userId), isNull(notices.readAt), lte(notices.createdAt, sql`(${seen})`)));
}
```

```ts title="src/lib/while-visible.ts"
/** Calls `ask` every `seconds` while somebody looks at the page, and at once when they come back to it. After a failure
 * it waits longer, up to five minutes, so a server in trouble gets less to do. Returns the way to stop. */
export function whileVisible(ask: () => unknown, seconds: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = seconds;
  let busy = false;
  let stopped = false;
  const looking = () => !stopped && document.visibilityState === "visible";

  async function run() {
    if (busy) return;
    busy = true;
    try {
      await ask();
      wait = seconds;
    } catch {
      wait = Math.max(seconds, Math.min(wait * 2, 300));
    }
    busy = false;
    plan();
  }
  function plan() {
    clearTimeout(timer);
    if (looking()) timer = setTimeout(() => void run(), wait * 1000);
  }
  const changed = () => {
    clearTimeout(timer);
    if (looking()) void run();
  };

  document.addEventListener("visibilitychange", changed);
  plan();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}
```

```ts title="src/lib/while-visible.test.ts"
import { afterEach, beforeEach, expect, test } from "bun:test";
import { whileVisible } from "./while-visible.ts";

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const look = (state: "visible" | "hidden") => {
  page.visibilityState = state;
  page.dispatchEvent(new Event("visibilitychange"));
};
let stop = () => {};
beforeEach(() => {
  page.visibilityState = "visible";
  Object.assign(globalThis, { document: page });
});
afterEach(() => {
  stop();
  Reflect.deleteProperty(globalThis, "document");
});

/** Resolves when `ask` was called that many times. */
function asked(times: number, fail = false) {
  let count = 0;
  const reached = new Promise<void>((resolve) => {
    stop = whileVisible(() => {
      if (++count === times) resolve();
      if (fail) throw new Error("offline");
    }, 0.01);
  });
  return { reached, count: () => count };
}

test("it asks again and again, also after a failure", async () => {
  await asked(3).reached;
  stop();
  await asked(3, true).reached;
});

test("a hidden page asks nothing, and asks at once when somebody comes back", async () => {
  const { reached, count } = asked(1);
  look("hidden");
  await Bun.sleep(60);
  expect(count()).toBe(0);
  look("visible");
  expect(count()).toBe(1);
  await reached;
});

test("nothing is asked after the page is gone", async () => {
  const { count } = asked(1);
  stop();
  look("visible");
  await Bun.sleep(60);
  expect(count()).toBe(0);
});
```

```ts title="src/features/notices/store.test.ts"
import { beforeEach, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { markRead, noticesOf, notify, unread } from "./store.server.ts";
import { notices } from "./tables.server.ts";

const answered = (question: string) => ({ kind: "answered", by: "Ben", question }) as const;
let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
});

test("a change that fails tells nobody", async () => {
  const change = db.transaction(async (tx) => {
    await notify(tx, ["ada"], answered("When?"));
    throw new Error("the rest failed");
  });
  await expect(change).rejects.toThrow("the rest failed");
  expect(await unread(db, "ada")).toBe(0);
});

test("reading covers what the person saw, and only their own", async () => {
  await notify(db, ["ada", "eve"], answered("When?"));
  await db.update(notices).set({ createdAt: sql`now() - interval '1 minute'` });
  const seen = await noticesOf(db, "ada");
  expect(seen.map((one) => one.what)).toEqual([answered("When?")]);
  await notify(db, ["ada"], answered("Where?"));
  await markRead(db, "eve", seen[0]!.id);
  expect(await unread(db, "eve")).toBe(1);
  await markRead(db, "ada", seen[0]!.id);
  expect(await unread(db, "ada")).toBe(1);
  expect((await noticesOf(db, "ada")).map((one) => one.readAt === null)).toEqual([true, false]);
});

test("the bell stops counting at 100", async () => {
  await notify(
    db,
    Array.from({ length: 130 }, () => "ada"),
    answered("Again?"),
  );
  expect(await unread(db, "ada")).toBe(100);
  await notify(db, [], answered("Nobody?"));
});
```

In the component of the bell:

```tsx
// TanStack Start: loads the loaders of this page again.
useEffect(() => whileVisible(() => router.invalidate(), 20), [router]);
// Next.js: renders this page again on the server.
useEffect(() => whileVisible(() => router.refresh(), 20), [router]);
```

On a heavy page ask only for the number, with a server function of its own.
