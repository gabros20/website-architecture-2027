# Notices, and pages that update themselves

The bell in the header: "Ben answered your question". The same small helper keeps any other page up to date.

- Store what happened, not the sentence. The person may read it in another language, and the sentence may change.
- Write the notice in the transaction of the change, so there is never one without the other.
- "Mark as read" covers what the person saw. What arrived a second later stays new.
- Asking every 20 seconds while somebody looks at the page is enough for most products, and works on every host. It stops in a hidden tab.
- Also by mail? Let a job ([jobs](../jobs/README.md)) look for notices that are still unread after an hour, and send one mail for all of them.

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
- Nothing deletes old ones. With [jobs](../jobs/README.md) add `{ column: notices.createdAt, days: 90 }` in a `keep.server.ts` of this folder.
- It reaches nobody who isn't on the site. There is no push message and no mail.
- For a chat, or several people in one document, twenty seconds is too slow. Then you need a connection that stays open: a service for it (Ably, Pusher, Liveblocks), or your own server with server-sent events. Send only "something changed" over it and load the data the usual way, so the rights are still checked in one place.

## Build on it

- **The bell** asks again while somebody looks at the page. On a heavy page ask only for the number, with a server function of its own.

  ```tsx
  // TanStack Start: loads the loaders of this page again.
  useEffect(() => whileVisible(() => router.invalidate(), 20), [router]);
  // Next.js: renders this page again on the server.
  useEffect(() => whileVisible(() => router.refresh(), 20), [router]);
  ```

- **Another kind of news** is a line in the type `Notice` and a sentence in every words file. Then `notify(tx, ids, { kind: … })` in the transaction of the change.
- **By mail too:** a job that looks for what is unread after an hour, and sends one mail for all of it.
- **Any page that should stay fresh** uses `whileVisible`, also without the bell.
- **Keep:** the kind and the names are stored, and never the sentence.
