# Jobs that got stuck

A mail that never left, a refund that Stripe didn't answer, everything that was waiting in a backup. The alarm says that there is something. Here a person of the staff sees what it is and decides: once more, or let it go.

- **It says what may happen twice.** `isHarmless` is true for jobs that say so themselves (`again` in [jobs](../jobs/README.md)). For all others look first whether it is done already, for example at Stripe.
- **A decision is about what was on the page.** When a server tried the job since then, or is at it right now, nothing happens and the answer is `false`. Load the list again.
- **The history knows who decided what,** also after the job is gone. It keeps the kind of the job, and nothing of what was in it.

## What is in it

| | |
| --- | --- |
| Brings along | [history](../history/README.md), [jobs](../jobs/README.md), [staff](../staff/README.md) |
| Pages | none |
| To call from your code | `jobsInTrouble`, `letGo`, `tryAgain` |
| Tests | `src/features/mend/store.test.ts` |

## Where it stops

- There is no page. A list with two buttons is yours, for staff only.
- It shows a hundred jobs, first those that nobody tries any more. `data` can hold a whole mail, so everybody on the staff can read it.
- It changes no job. When the data is wrong, let it go and plan a right one in your code.

## Build on it

- **Your page:** guard it like every page for [staff](../staff/README.md). Show `error` in small type and `isHarmless` in plain words: "Look first whether this is done already".
- **Many at once** after a service was away: call `tryAgain` for each. With [ops](../ops/README.md) an agent does that by itself for the harmless ones.
- **Keep:** both functions get the `tries` from the page. Without it two people start the same refund.
