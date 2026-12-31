# What happened to this one, and who did it

"Why can't I sign in any more?" "Who gave the money back?" A line in the same transaction as the change answers that months later. The log can't: it is gone after some days, and nobody finds one person in it.

- **`note` belongs into the transaction of the change.** Then there is never one without the other.
- **Ids and words of the code, no names and no text of a visitor:** `user:…`, `suspend`, `stripe:sub_123`. So a line can stay when an account is deleted.
- **For what somebody will ask about:** what your staff do, money, rights, deleting. Not for every click, that is what counting visits is for.
- What the table of the thing already says needs no line. [access](../access/README.md) knows by itself when a right began, where it came from and why it ended.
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
| Used by | [mend](../mend/README.md), [staff](../staff/README.md) |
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
