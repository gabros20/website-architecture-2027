# Who may use what, until when, and how much of it

A course somebody bought, a plan for a month, 100 pictures, ten seats for a team, a gift that nobody has opened yet, a free trial. This keeps who has a right to something and where it came from. It knows nothing of payments: [selling](../selling/README.md) is one way to get a right, and somebody from your staff who says sorry is another. Limits against abuse are [limits](../limits/README.md), and you often need both.

Two kinds of rights are enough for everything we tried ([forty formats of selling](https://github.com/gabros20/website-architecture-2027/blob/main/docs/selling.md)): one for a **time**, and one that is **counted**.

- **Every right has a source,** such as `stripe:sub_123`, `trial:<id>` or `staff:anna/sorry`. When a source ends, only what it gave ends. Somebody who bought a course and has it through a plan too keeps it when the plan is over.
- **`give` sets, it doesn't add.** Calling it ten times changes nothing. What a source gave before and no longer gives is over: that is how somebody goes from the large plan to the small one.
- **The owner is a name:** `user:…`, `team:4`, `advert:77`, `everyone`. Ask with `me(user.id)`, or with `me(user.id, "team:4")` for somebody in a team.
- **A code is an owner whose name is a secret.** A gift, a voucher, a purchase without an account, twenty places for a company: give it to `ownerOf(code)`, send the link, and `pass` it on to whoever opens it. It works once, and money that goes back later still finds it.
- **Ask in the query of the content,** and not only on the page: `may(…)` goes into the `where`. A file or a film gets a signed address that ends after some minutes ([uploads](../uploads/README.md)).
- **Take credits before the work, and put the work into `spend`:** a job, a row, a right. It runs once for each id, in the same transaction, so a second click on the same thing does nothing. When the work fails later, `giveBack(db, id)` returns them. When a long answer needed fewer, `giveBack(db, id, { used: 3 })` says how many it was, as often as you like.
- **Credits that end first are used first.** Credits for each month are a source for each month: `stripe:sub_123/2027-01`.
- **A credit can become access.** "A film for 48 hours, within 30 days" is one credit, and `spend` gives the 48 hours. Their source begins with the one of the credit, so a refund ends them too.
- **In the two AI templates credits pay for answers.** When a limit of somebody is full, credits of the kind `answers` take over, one for each quarter of a dollar that the provider gets (`CREDIT` in `features/usage/credit.server.ts`). They are taken only then and only as many as the next call needs, and what a call doesn't use is there for the next. So a provider that is down costs nobody a credit. Your net for everybody together stays on top. Sell them with `{ credits: { answers: 20 } }`, for more than they cost you.
- **More may be used than there is,** when a team of five changes to three seats. Nobody is thrown out, and nobody new gets in.
- Rows end and are never deleted, so "why did my access stop on Tuesday" has an answer: `rightsOf`, `creditsOf` and `spentOf` say where each right and credit came from, why it ended, and what the credits went on. An account that is deleted leaves its id here, and no name.

```ts
// A page with a lesson. No row: send them to the offer.
const [lesson] = await db.select().from(lessons).where(and(eq(lessons.id, id), may(db, me(user.id), "course:astro")));

// A picture for five credits. `id` comes from the form, so a second click has the same one.
await spend(db, { id, owner: `user:${user.id}`, kind: "picture", amount: 5 }, (tx) => later(tx, "picture", { id, prompt }));

// Two weeks for free, once for each person: the source has their name, and it stays.
const trial = `trial:${user.id}`;
if (!(await known(db, trial))) await give(db, trial, `user:${user.id}`, { access: ["plan:pro"], ends: inTwoWeeks });

// A code of a campaign, a free month for the first 100. `idOf` makes the same id for the same person each time.
await give(db, "campaign:launch", ownerOf("LAUNCH"), { credits: { month: 100 }, ends });
await spend(db, { id: idOf(`launch/${user.id}`), owner: ownerOf(typed), kind: "month" }, (tx, source) =>
  give(tx, `${source}/${user.id}`, `user:${user.id}`, { access: ["plan:pro"], ends: inAMonth }));
```

A typed code can be guessed, so count the tries of each visitor. And never `pass` on what belongs to such a word: the first one would get all hundred. `isSecret` tells the two apart.

**In the chat and the agents** (templates with `src/features/usage/limits.ts`) somebody with `plan:pro` may spend five times as much. The numbers are in that file, count from the next question on, and the page about usage shows them. When the plan ends, the small numbers count again.

`race.test.ts` lets everybody buy, spend, open and cancel at the same moment. It needs a real, empty Postgres: `RACE_URL=postgres://… bun test access/race`. Run it after every change here.

## What is in it

| | |
| --- | --- |
| Used by | [ai](../ai/README.md), [selling](../selling/README.md) |
| Pages | `/mine` (signed in) |
| Tables | `access`, `credits`, `spent`, `taken` |
| To call from your code | `end`, `give`, `giveBack`, `has`, `idOf`, `isSecret`, `known`, `left`, `may`, `me`, `newCode`, `ownerOf`, `pass`, `since`, `spend`, `under` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/access/access.test.ts`, `src/features/access/race.test.ts`, `src/features/access/rights.test.ts`, `src/features/usage/credit.test.ts`, `src/features/usage/credits/race.test.ts`, `src/features/usage/plan.test.ts`, `tests/e2e/access.spec.ts` |

## Where it stops

- The rows about credits that never end stay as long as the credits, one for each click. For millions of small steps count in larger pieces, such as a minute instead of a word.
- `spentOf` gives the `id` of each `spend`. What it was for stands in your table.
- `/mine` shows somebody what they can use, what is left, and why something is over. It has no price and no way to get more: `selling` brings that, or you call `give` yourself, for a trial or a sorry.
- Every right is for a time or counted. "The tenth is free" and other rules of a shop belong to whoever takes the money.
- A right that ends is noticed at the next question. A page that is open stays open, and a signed address of a file works until it runs out.
- It opens nothing outside. A room in a chat or a list at another service needs a job of yours that follows `may`.

## While a page is open

- **A right ends:** `/mine` still shows it until it is loaded again. What it opened asks anew each time, so nothing more opens.
- **It was given in the meantime:** it works at once, and the next page that asks shows it.

## Build on it

- **Lessons that open one after the other:** `since(db, me(userId), "course:astro")` says from when somebody may use it, or null. Count the days from there.
- **Another right** is a name, such as `course:second`. Nothing has to be registered: `give` it, and ask with `may` in the `where` of the content.
- **Another way to get one,** such as an invoice, an import or a contract, calls `give` with a source of its own. The other sources don't notice.
- **"Why do I have this?"** comes from `rightsOf(db, me(user.id))`. `/mine` answers it. The source is a word for you, so the page only gets what stands before the colon, and `from` in `words/access.en.ts` has a word for it. `names` and `why` there are for your rights and your reasons. For support ask `isStaff` first, and then with the names of the customer.
- **Something else to count** is a word: `spend(db, { id, owner, kind: "picture" }, (tx) => later(tx, "draw", …))`.
- **Keep:** all writing goes through `give`, `end`, `spend`, `giveBack` and `pass`, and each writes to the tables in the order that `store.server.ts` names. After a change in them run `race.test.ts`.

## In your files

```ts into="src/words/en.ts" after="  problems: {"
    credits: "You don't have enough credits for this.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    credits: "Ehhez nincs elég kredited.",
```

```ts into="src/features/usage/limits.ts" after='import type { Db } from "../../server/db.server.ts";' only="ai"
import { has, me } from "../access/store.server.ts";
import { payFrom } from "./credit.server.ts";
```

```ts into="src/features/usage/limits.ts" before=" function limitsOf(" only="ai"
 async
```

```ts into="src/features/usage/limits.ts" after="  const dollars = { hours: 1, week: 5 };" only="ai"
  if (await has(db, me(userId), "plan:pro")) Object.assign(dollars, { hours: 5, week: 25 });
```

```ts into="src/features/usage/limits.ts" before="  return Promise.resolve(limits);" only="ai"
  payFrom(db, userId, limits);
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { accessWords } from "./access.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  access: accessWords,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { accessWords } from "./access.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  access: accessWords,
```

```tsx into="src/routes/_signed-in/account.tsx" before='import { titled } from "../../lib/seo.ts";' only="tanstack"
import { ToMine } from "../../features/access/Mine.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" before="      <DeleteAccount" only="tanstack"
      <ToMine t={words.access} />
```

```tsx into="src/app/[lang]/account/page.tsx" before='import { unlisted } from "../../../lib/seo.ts";' only="nextjs"
import { ToMine } from "../../../features/access/Mine.tsx";
```

```tsx into="src/app/[lang]/account/page.tsx" before="      <DeleteAccount" only="nextjs"
      <ToMine t={words.access} />
```
