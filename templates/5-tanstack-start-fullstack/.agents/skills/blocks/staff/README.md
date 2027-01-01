# Staff

The people who run the product: they look up an account, suspend one, answer a complaint. This is about the whole product. Rights inside one customer's team are in [teams](../teams/README.md).

- Being staff is a row in a table of its own, not a field of the account. No form and no call to the login service can reach it.
- No page makes somebody staff. Do it in the database: `insert into staff (id) select id from "user" where email = '…' and email_verified`.
- Every query asks whether the person is staff, in the query itself. For everybody else the pages answer 404, so nobody learns they exist.
- Suspending somebody ends their sessions and stops the next login, also through Google. What works in their name without a login stops too: API keys, connected apps and schedules ask `mayAct` in `features/account/acting.server.ts`. The pages ask nothing, so it costs them nothing.
- What staff do is written down in the same transaction, with [history](../history/README.md): `historyOf(db, "user:<id>")`.

## What is in it

| | |
| --- | --- |
| Brings along | [history](../history/README.md) |
| Used by | [booking](../booking/README.md), [forms](../forms/README.md), [mend](../mend/README.md) |
| Pages | none |
| Tables | `staff`, `suspensions` |
| To call from your code | `asStaff`, `isStaff`, `people`, `restore`, `suspend` |
| Adds itself to | `server/stops.ts` |
| Tests | `src/features/staff/store.test.ts` |

## Where it stops

- There are no pages. Here are the queries for finding, suspending and letting somebody in again.
- Everybody on the staff may do the same.
- The search gives 50 people.
- A job that had begun before the suspension is finished. In `7-ai-agents` an answer, a helper or a build ends before its next step, and only the tool that is running right then is finished. What an [agent service](../agents/README.md) is doing for them is stopped by a job.
- **What somebody pays for goes on.** Suspending is about what they do, and their money is a decision of its own. They can't get in to cancel, so end the plan at Stripe, and give money back if that is right. Withdrawing works without a login.
- Signing in as somebody else to see their screen is a big right, and it isn't here. If support needs it, use the `admin` plugin of Better Auth, which ends such a session by itself, and write it into the history.

## Build on it

- **A page for staff:** guard it with `isStaff()` and answer 404.
- **Another thing that staff may do** is a query with `asStaff(db, staffId)` in its `where`, and a `note` in the same transaction.
- **Work of your own that runs somewhere else** ends with a line in `server/halts.ts`. What asks `mayAct` before each step needs none.
- **Two kinds of staff** are a column in `staff` that `asStaff` asks for.
- **Your own browser tests** need somebody from the staff, and no page can make one. `tests/e2e/seed.ts` does, before `bun run preview` starts the server.
- **Keep:** nobody becomes staff through a page.

## In your files

Without its line in the plugins, a suspended person signs in again:

```ts into="src/server/auth.server.ts" before="import { authOptions"
import { noSuspended } from "../features/staff/no-suspended.server.ts";
```

```ts into="src/server/auth.server.ts" after="    plugins: ["
      noSuspended(),
```

```ts into="src/words/en.ts" after="  problems: {"
    suspended: "This account is closed. Write to us if you think that's a mistake.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    suspended: "Ezt a fiókot lezártuk. Írj nekünk, ha szerinted tévedés.",
```
