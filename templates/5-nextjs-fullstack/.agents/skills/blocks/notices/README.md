# Notices, and pages that update themselves

The bell in the header says how many are new, and `/notices` says what: "Ben answered your question". The same small helper keeps any other page up to date.

- Store what happened, not the sentence. The person may read it in another language, and the sentence may change.
- Write the notice in the transaction of the change, so there is never one without the other.
- "Mark as read" covers what the person saw. What arrived a second later stays new.
- Asking every 30 seconds while somebody looks at the page is enough for most products, and works on every host. It stops in a hidden tab.
- Also by mail? Let a job ([jobs](../jobs/README.md)) look for notices that are still unread after an hour, and send one mail for all of them.

## What is in it

| | |
| --- | --- |
| Pages | `/notices` (signed in) |
| Addresses | `/api/notices` |
| Tables | `notices` |
| To call from your code | `markRead`, `noticesOf`, `notify`, `unread` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/notices/store.test.ts`, `src/lib/while-visible.test.ts`, `tests/e2e/notices.spec.ts` |

## Where it stops

- The two kinds in it are examples, and nothing calls `notify` yet. Put in yours.
- It shows the last 30 and counts up to 100.
- After 90 days a notice is gone, read or not.
- It reaches nobody who isn't on the site. There is no push message and no mail.
- For a chat, or several people in one document, half a minute is too slow. Then you need a connection that stays open: a service for it (Ably, Pusher, Liveblocks), or your own server with server-sent events. Send only "something changed" over it and load the data the usual way, so the rights are still checked in one place.

## While a page is open

- **Something new arrives:** the bell counts it within half a minute, and at once when they come back to the tab. The page shows it when it is loaded again.
- **They mark all as read:** that covers what was on the screen. What came later stays new.

## Build on it

- **A page of yours that stays fresh** uses the same helper:

  ```tsx
  // TanStack Start: loads the loaders of this page again.
  useEffect(() => whileVisible(() => router.invalidate(), 20), [router]);
  // Next.js: renders this page again on the server.
  useEffect(() => whileVisible(() => router.refresh(), 20), [router]);
  ```

- **Another kind of news** is a line in the type `Notice` in `notice.ts` and a sentence in every words file. Then `notify(tx, ids, { kind: … })` in the transaction of the change. Where a click leads says `leadsTo`.
- **By mail too:** a job that looks for what is unread after an hour, and sends one mail for all of it.
- **Keep:** the kind and the names are stored, and never the sentence.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { noticeWords } from "./notices.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  notices: noticeWords,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { noticeWords } from "./notices.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  notices: noticeWords,
```

```tsx into="src/routes/__root.tsx" before='import { brand } from "../lib/brand.ts";' only="tanstack"
import { Bell } from "../features/notices/Bell.tsx";
```

```tsx into="src/routes/__root.tsx" before="          </nav>" only="tanstack"
            {user && <Bell t={words.notices} />}
```

```tsx into="src/features/account/Header.tsx" before='import { LanguageSwitch, SignOut, WatchAccount } from "./HeaderLinks.tsx";' only="nextjs"
import { Bell } from "../notices/Bell.tsx";
```

```tsx into="src/features/account/Header.tsx" before="      </nav>" only="nextjs"
        {user && <Bell t={words.notices} />}
```
