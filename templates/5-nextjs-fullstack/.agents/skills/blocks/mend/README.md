# Jobs that got stuck

A mail that never left, a refund that Stripe didn't answer, everything that was waiting in a backup. The alarm says that there is something. At `/stuck` a person of the staff sees what it is and decides: once more, or let it go.

- **It says what may happen twice.** Jobs that do no harm say so themselves (`again` in [jobs](../jobs/README.md)). For all others the page asks to look first whether it is done already, for example at Stripe, and asks once more before it starts.
- **A decision is about what was on the page.** When a server tried the job since then, or is at it right now, nothing happens, and the page shows how it is now.
- **The history knows who decided what,** also after the job is gone. It keeps the kind of the job, and nothing of what was in it.

## What is in it

| | |
| --- | --- |
| Brings along | [history](../history/README.md), [jobs](../jobs/README.md), [staff](../staff/README.md) |
| Pages | `/stuck` (signed in) |
| To call from your code | `jobsInTrouble`, `letGo`, `tryAgain` |
| Tests | `src/features/mend/store.test.ts`, `tests/e2e/mend.spec.ts` |

## Where it stops

- The page is not linked yet. Whoever reads it needs a row in `staff`, see [staff](../staff/README.md).
- It shows a hundred jobs, first those that nobody tries any more. `data` can hold a whole mail, so everybody on the staff can read it.
- It changes no job. When the data is wrong, let it go and plan a right one in your code.

## While a page is open

- **A colleague or a server was faster:** nothing happens twice. The page says that something has changed, and shows the list as it is now.
- **The answer got lost:** press again. A job that somebody decided about since is not touched a second time.

## Build on it

- **A name for each job** instead of its name in the code: a line for each kind in `words/mend.*.ts`, and `{t.kinds[kind] ?? kind}` in `Stuck.tsx`.
- **Say where to look.** A job that Stripe does could link to its customer there. The id is in `data`.
- **Many at once** after a service was away: call `tryAgain` for each. With [ops](../ops/README.md) an agent does that by itself for the harmless ones.
- **Keep:** both functions get the `tries` from the page. Without it two people start the same refund.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { mend } from "./mend.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  mend,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { mend } from "./mend.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  mend,
```

```ts into="src/features/jobs/store.server.ts" after='Look into the table "jobs"'
, or open /stuck
```

```ts into="src/features/staff/places.ts" after='  { path: "/people", name: words.staff.title },'
  { path: "/stuck", name: words.mend.title },
```
