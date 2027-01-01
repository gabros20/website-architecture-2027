# Staff

The people who run the product: they look up an account, suspend one, answer a complaint. This is about the whole product. Rights inside one customer's team are in [teams](../teams/README.md).

- Being staff is a row in a table of its own, not a field of the account. No form and no call to the login service can reach it.
- No page makes somebody staff. `bun run staff ada@example.com` does, on the database in `DATABASE_URL`, or on the one of `bun run dev` while that is stopped. With `--remove` they are staff no longer. On a server without this folder: `insert into staff (id) select id from "user" where email = '…' and email_verified and two_factor_enabled`.
- **Staff sign in with a second step,** because they can close every account, and a password alone is soon known to somebody. They turn it on at `/account` first. Until then that says what is missing, and whoever turns it off is staff no longer.
- Staff find people at `/people`. Somebody's page has what they are, the button to suspend them or to let them in again, and what happened before. The way there, and to the staff pages of other blocks, stands on their own account page.
- Every query asks whether the person is staff, in the query itself. For everybody else the pages answer 404, so nobody learns they exist.
- Suspending somebody ends their sessions and stops the next login, also through Google. What works in their name without a login stops too: API keys, connected apps and schedules ask `mayAct` in `features/account/acting.server.ts`. The pages ask nothing, so it costs them nothing.
- What staff do is written down in the same transaction, with [history](../history/README.md): `historyOf(db, "user:<id>")`.

## What is in it

| | |
| --- | --- |
| Brings along | [history](../history/README.md), [second-step](../second-step/README.md) |
| Used by | [booking](../booking/README.md), [forms](../forms/README.md), [mend](../mend/README.md) |
| Pages | `/people/<id>` (signed in), `/people/index` (signed in) |
| Tables | `staff`, `suspensions` |
| To call from your code | `asStaff`, `isStaff`, `people`, `personPage`, `restore`, `suspend` |
| Adds itself to | `server/stops.ts` |
| Tests | `src/features/staff/store.test.ts`, `tests/e2e/staff.spec.ts` |

## Where it stops

- Everybody on the staff may do the same.
- The page shows the newest 50 people, and a search at most 50. Nobody can page through all of them.
- The reason is one of five words in `input.ts`, and no text. So the history can keep it when the account is gone, and nobody writes about a person there.
- A job that had begun before the suspension is finished. In `7-ai-agents` an answer, a helper or a build ends before its next step, and only the tool that is running right then is finished. What an [agent service](../agents/README.md) is doing for them is stopped by a job.
- **What somebody pays for goes on.** Suspending is about what they do, and their money is a decision of its own. They can't get in to cancel, so end the plan at Stripe, and give money back if that is right. Withdrawing works without a login.
- Signing in as somebody else to see their screen is a big right, and it isn't here. If support needs it, use the `admin` plugin of Better Auth, which ends such a session by itself, and write it into the history.

## While a page is open

- **A colleague was faster:** the page says that something has changed and shows the person as they are now. In the history it is one act.
- **Somebody is suspended while they work:** their next click leads to the login, which says why it stays closed.
- **You are no longer staff,** or have turned your second step off: the next click finds no such page.

## Build on it

- **More about a person,** such as what they bought, goes into `Person.tsx` and its query into `personPage`.
- **Something else in the history** gets its sentence in `did` of `words/staff.en.ts`. Without one its word of the code stands there.
- **Another page for staff:** guard it with `isStaff()` and answer 404, and give it a line in `features/staff/places.ts`.
- **Another thing that staff may do** is a query with `asStaff(db, staffId)` in its `where`, and a `note` in the same transaction.
- **Work of your own that runs somewhere else** ends with a line in `server/halts.ts`. What asks `mayAct` before each step needs none.
- **Two kinds of staff** are a column in `staff` that `asStaff` asks for.
- **Your own browser tests** need somebody from the staff, and no page can make one. `tests/e2e/seeds/staff.ts` does, before `bun run preview` starts the server, and `signInAsStaff(page)` signs them in. Another file beside it fills your own tables.
- **Keep:** nobody becomes staff through a page, and nobody is staff with a password alone.

## In your files

Without its line in the plugins, a suspended person signs in again:

```ts into="src/server/auth.server.ts" before="import { authOptions"
import { noSuspended } from "../features/staff/no-suspended.server.ts";
```

```ts into="src/server/auth.server.ts" after="    plugins: ["
      noSuspended(),
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { staffProblems, staffWords } from "./staff.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  staff: staffWords,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...staffProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { staffProblems, staffWords } from "./staff.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  staff: staffWords,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...staffProblems,
```

```tsx into="src/routes/_signed-in/account.tsx" before='import { titled } from "../../lib/seo.ts";' only="tanstack"
import { amStaff } from "../../features/staff/functions.ts";
import { places } from "../../features/staff/places.ts";
import { StaffLinks } from "../../features/staff/StaffLinks.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" after="      hasPassword," only="tanstack"
      isStaff: await amStaff(),
```

```tsx into="src/routes/_signed-in/account.tsx" before="      {hasPassword ? <ChangePassword t={t.change} /> : <NoPassword mail={mail} t={t.google} />}" only="tanstack"
      <StaffLinks places={Route.useLoaderData().isStaff ? places(words) : []} title={words.staff.area} />
```

```tsx into="src/app/[lang]/account/page.tsx" before='import { unlisted } from "../../../lib/seo.ts";' only="nextjs"
import { placesFor } from "../../../features/staff/places.server.ts";
import { StaffLinks } from "../../../features/staff/StaffLinks.tsx";
```

```tsx into="src/app/[lang]/account/page.tsx" before="      {hasPassword ? <ChangePassword t={t.change} /> : <NoPassword mail={mailWorks()} t={t.google} />}" only="nextjs"
      <StaffLinks places={await placesFor(user.id, words)} title={words.staff.area} />
```

```json into="package.json"
{ "scripts": { "staff": "bun --conditions=react-server scripts/staff.ts" } }
```
