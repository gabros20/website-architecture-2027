# When something is wrong and nothing failed

Somebody paid and has no access. A booking is confirmed, and its hour is free. Nothing in the log, because no code threw an error. It was never written, or somebody changed a row by hand. This asks the database every five minutes whether everything is as it must be, and tells you when it isn't.

- **A watch is a question whose answer has to be zero.** It is a query that counts, and one line that says what it means. It stands in `features/<name>/watches.server.ts`, beside the code whose promise it guards.
- **You hear when it begins, once a day while it lasts, and when it is over.** Not every five minutes.
- **It only reads.** The database refuses anything else, and stops a question after ten seconds. A question that can't be asked counts as wrong, or a typing mistake would look like good news.
- **Leave time for what is normal.** "Paid and no access" is true for a second in every purchase. Ask for payments that are older than ten minutes.
- **Two are there from the start:** connections to the database that run out, and more than a hundred wrong passwords in an hour. The login stops one address after five tries a minute, and nobody would hear of a thousand addresses that take turns. What is kept is one number for each hour.
- **The line goes to a chat.** Numbers are fine, names of people aren't.
- Write one for each thing that costs money or trust when it is wrong. Five good ones are plenty. What the database can promise itself, with `check`, `unique` or `references`, needs none.

```ts
import { and, isNull, lt, sql } from "drizzle-orm";
import type { Watch } from "../watch/store.server.ts";
import { orders } from "./tables.server.ts";

export const unsentOrders: Watch = {
  about: "Orders that were paid more than a day ago and not sent",
  ask: (db) => db.$count(orders, and(isNull(orders.sentAt), lt(orders.paidAt, sql`now() - interval '1 day'`))),
};
```

`bun run add` gives every such file its line in `server/watches.ts`. For one that you write yourself, add it.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](../jobs/README.md) |
| Used by | [ops](../ops/README.md), [selling](../selling/README.md) |
| Pages | none |
| Tables | `missed_sign_ins`, `watches` |
| To call from your code | `askWatches`, `troubles` |
| Adds itself to | `server/keep.ts`, `server/rounds.ts`, `server/watches.ts` |
| Tests | `src/features/watch/missed.test.ts`, `src/features/watch/watch.test.ts` |

## Where it stops

- It asks this database and nothing else. Whether the website can be reached is a question for somebody outside, see [jobs](../jobs/README.md).
- It asks as often as the clock runs: every five minutes on a server, once an hour on the free plan of Vercel.
- It says how many are wrong, and not which ones. The query that finds them is yours to run.

## Build on it

- **Another question** is an export of the type `Watch` in `features/<name>/watches.server.ts` and its line in `server/watches.ts`. Give it a test with a row that is wrong and one that is right.
- **What to ask:** take each promise that costs money or trust, and count the rows that break it.
- **Keep:** it only looks. What can be mended safely is a repair in [ops](../ops/README.md).

## In your files

The wrong passwords are counted by the login, so it gets one more plugin:

```ts into="src/server/auth.server.ts" before='import { authOptions, googleKeys } from "./auth-options.server.ts";'
import { countMissed } from "../features/watch/missed.server.ts";
```

```ts into="src/server/auth.server.ts" after="    plugins: ["
      countMissed(db),
```
