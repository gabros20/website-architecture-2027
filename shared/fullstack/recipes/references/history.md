# What happened to this one, and who did it

"Why can't I sign in any more?" "Who gave the money back?" A line in the same transaction as the change answers that months later. The log can't: it is gone after some days, and nobody finds one person in it.

- **`note` belongs into the transaction of the change.** Then there is never one without the other.
- **Ids and words of the code, no names and no text of a visitor:** `user:…`, `suspend`, `stripe:sub_123`. So a line can stay when an account is deleted.
- **For what somebody will ask about:** what your staff do, money, rights, deleting. Not for every click, that is what counting visits is for.
- What the table of the thing already says needs no line. [access.md](access.md) knows by itself when a right began, where it came from and why it ended.
- Two years, then it is deleted. Change that in `keep.server.ts`.

```ts
await db.transaction(async (tx) => {
  await end(tx, source, "Refunded", { undo: true });
  await note(tx, { who: `user:${staffId}`, did: "refund", about: `user:${userId}`, more: { source } });
});
const lines = await historyOf(db, `user:${userId}`);
```

## What is in it

| | |
| --- | --- |
| Used by | [staff](staff.md) |
| Pages | none |
| Tables | `history` |
| To call from your code | `historyOf`, `note` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/history/history.test.ts` |

## Where it stops

- It writes down what you tell it. Nothing is recorded by itself, and nothing about who only looked.
- It has no page. `historyOf` gives the last 100 lines about one person or thing.
- Whoever can write to the database can change it, so it is a help for support and no evidence for a court.

## Build on it

- **Another thing to note:** `note(tx, { who, did, about, more })` beside the change, in its transaction.
- **On a page for staff** show `historyOf(db, "user:<id>")` with a sentence for each `did` in your words files.
- **Keep:** ids and words of the code only. Then a line may outlive the person.

## The code

```ts title="src/features/history/tables.server.ts"
import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

/** Nothing here points at an account, so a line outlives everybody in it. */
export const history = pgTable(
  "history",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Who did it: user:…, or the name of a service. */
    who: text().notNull(),
    /** One word of the code, such as "suspend". */
    did: text().notNull(),
    /** Whom or what it was about: user:…, order:… */
    about: text().notNull(),
    more: jsonb().$type<Record<string, string | number | boolean>>(),
    createdAt: created,
  },
  (t) => [index().on(t.about, t.createdAt)],
);
```

```ts title="src/features/history/store.server.ts"
import { desc, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { history } from "./tables.server.ts";

/** Call it in the transaction of the change. Only ids and words of the code. */
export const note = (tx: Db, line: Omit<typeof history.$inferInsert, "id" | "createdAt">) =>
  tx.insert(history).values(line);

/** What happened to one person or thing, the newest first. Ask who wants to know before you show it. */
export const historyOf = (db: Db, about: string) =>
  db
    .select()
    .from(history)
    .where(eq(history.about, about))
    .orderBy(desc(history.createdAt), desc(history.id))
    .limit(100);
```

```ts title="src/features/history/keep.server.ts"
import { history } from "./tables.server.ts";

export const oldHistory = { column: history.createdAt, days: 730 };
```

```ts title="src/features/history/history.test.ts"
import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { historyOf, note } from "./store.server.ts";

test("a line is there exactly when its change is", async () => {
  const db = await openPglite("memory");
  const line = { who: "user:anna", did: "suspend", about: "user:ada" };
  await note(db, { ...line, more: { reason: "spam" } });
  await note(db, { ...line, about: "user:ben" });
  const change = db.transaction(async (tx) => {
    await note(tx, { ...line, did: "restore" });
    throw new Error("no");
  });
  await expect(change).rejects.toThrow("no");
  expect(await historyOf(db, "user:ada")).toMatchObject([{ ...line, more: { reason: "spam" } }]);
});
```
