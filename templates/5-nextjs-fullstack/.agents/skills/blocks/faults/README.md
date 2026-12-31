# An error is told once, and then counted

The log has every error, and nobody reads it. This keeps one row for each kind of error in your database, with how often and since when, and says in the chat when a new one appears. It is what most small projects use an error service for.

- **It listens to the log,** so whatever this server writes as an error with a place in the code counts: yours, those of the framework and of the login. Nothing to wrap, nothing to call.
- **Jobs that fail aren't counted.** They are tried again, and [jobs](../jobs/README.md) says when that takes too long.
- **You hear of a new kind of error within seconds,** in one message for all that came together. The same again only after 100 times, and after 10,000. What hasn't happened for two weeks is forgotten, so when it comes back it is new.
- **After a release that mends something,** forget all errors: `delete from faults`, or the repair `forgetFaults` of [ops](../ops/README.md). Whatever still happens is told again.
- **You are told the kind and the place,** such as `StripeError 503, at pay in checkout.mjs`, and nothing else. The message goes to a chat and perhaps to a model, and a name without quotes looks like any other word. The table has the text without addresses, links, numbers and whatever stands in quotes. The whole error is in your log. Search there for the time.
- **A flood makes a number bigger, and never the table.** While one saving is on its way, the others only count. More than 200 kinds are one row "many more".
- **When the database is gone, nothing is saved.** That is what `/api/health` and a service outside are for ([jobs](../jobs/README.md)).

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](../jobs/README.md) |
| Used by | [ops](../ops/README.md) |
| Pages | none |
| Tables | `faults` |
| To call from your code | `keepFaults`, `openFaults`, `saveFault`, `tellFaults` |
| Adds itself to | `server/keep.ts`, `server/rounds.ts` |
| Tests | `src/features/faults/faults.test.ts` |

## Where it stops

- It counts kinds of errors. Which person it was and what they clicked before is not kept.
- It hears only what this server logs as an error with a place in the code.
- There is no page. The message is the page, and your log has the details.
- Errors in the browser aren't here. Anybody can send them, extensions cause most of them, and without a map of the source they say `t is undefined`. When you need those, or the steps before an error, take a service that understands the clients of Sentry: [GlitchTip](https://glitchtip.com) and [Bugsink](https://www.bugsink.com) run on a server of your own.

## Build on it

- **A page for staff** reads `openFaults(db)`: `what` has the text, `kind` only what may go anywhere. Guard it as [staff](../staff/README.md) says.
- **Louder or quieter:** `NEW` in `store.server.ts` says when a kind is told again.
- **An agent that looks into it** is [ops](../ops/README.md).
- **Keep:** `readFault` cleans the text before anything is saved. When something slips through, add it to the test first.

## In your files

```ts into="src/server/boot.ts" before='import { env } from "./env.server.ts";' only="tanstack"
import { keepFaults } from "../features/faults/store.server.ts";
import { getDb } from "./db.server.ts";
```

```ts into="src/server/boot.ts" after="  env();" only="tanstack"
  keepFaults(getDb);
```

```ts into="src/instrumentation.ts" after='  const { env } = await import("./server/env.server.ts");' only="nextjs"
  const { getDb } = await import("./server/db.server.ts");
  const { keepFaults } = await import("./features/faults/store.server.ts");
```

```ts into="src/instrumentation.ts" after="    env();" only="nextjs"
    keepFaults(getDb);
```

The code of a built Next.js has no names left, so the route says where it was:

```ts into="src/instrumentation.ts" after='  const { digest = "no digest" } = error as { digest?: string };' only="nextjs"
  globalThis.faults?.placed(error, `${method} ${routePath}`);
```

```ts into="src/instrumentation.ts" before=" routeType }) => {" only="nextjs"
 routePath,
```
