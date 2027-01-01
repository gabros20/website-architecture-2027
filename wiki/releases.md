---
title: Releases
updated: 2027-01-01
---

# Releases

**In short:** newest first. Each entry has what changed, the research behind it, and the numbers. `git checkout <template>@<version>` brings any of them back.

## 2027-01-01, Astro 7.5.5

`2-astro-vanilla` **1.4.1** and `3-astro-react-islands` **1.5.1**

- **Astro 7.5.5** escapes `<` in attributes too. Before, a value that contained `</noscript>` or `</iframe>` ended the element around it, and what came after counted as HTML. Three newer versions are out and not yet three days old. None of them mends something that 7.5.5 broke.
- **pnpm waits three days as well** (2). Bun refused packages that young in every other template. Here nothing did, and three packages of Astro were one day old. `pnpm-workspace.yaml` says it now, and `bun run check` wants it in every template. **In your copy:** take over that file, it has two lines.

Measured again: the pages weigh exactly what they did, and `3-astro-react-islands` installs 377 packages instead of 375. Tried in Chrome, Firefox and WebKit (2) and in its image (3).

## 2027-01-01, what the second opinion found

`5-tanstack-start-fullstack` **1.15.1**, `5-nextjs-fullstack` **1.10.1**, `6-ai-chat` **1.10.1**, `7-ai-agents` **1.12.1** and `8-agent-service` **1.11.1**

[Astra read everything again](../docs/research/second-opinion-2027-01-01.md), and a [map of the code](../docs/services.md#5-seeing-how-it-hangs-together) shows now how each project hangs together. No page changed, so the numbers of the release below still hold. There is no migration.

### Mended

- **A server that hangs starts again** (all five). Docker left it alone and only wrote `unhealthy`. Now `deploy/healthy.mjs` ends it after three times without any answer. **In your copy:** take over that file, the two lines with `healthy.mjs` in the Dockerfile, and `init: true` for `app` in `deploy/compose.yml`.
- **The agent for alarms can report** (block `ops`). The guide made a key that couldn't read the answer, so people always heard "can't be reached". **In your service:** `bun run key change <app> --may read,work`. The key stays.
- **A confirmed file stays what it was** (block `uploads`), also when two confirmations come at once.
- **The clock goes on** (block `jobs`) when one look at the jobs never comes back.
- **A page keeps its title while it refreshes** (`5-nextjs-fullstack`). Next.js sent it after the rest, and in 6 of 130 tries the tab showed the bare address for a third of a second. With `htmlLimitedBots: /.*/` in `next.config.ts` it never did. **In your copy:** take over that line
- **A chat message that arrived counts as sent** (`8-agent-service`), also when its sender comes back late.
- `bun run blocks uses` names all jobs of a block. Those written as `async function` were missing.

## 2027-01-01, the foundation is audited, and the pages explain themselves

`0-single-html` **1.5.0**, `1-vite-vanilla` **1.5.0**, `2-astro-vanilla` **1.4.0**, `3-astro-react-islands` **1.5.0**, `4-react-spa` **1.7.0**, `5-tanstack-start-fullstack` **1.15.0**, `5-nextjs-fullstack` **1.10.0**, `6-ai-chat` **1.10.0**, `7-ai-agents` **1.12.0** and `8-agent-service` **1.11.0**

The largest release so far. [Astra reviewed the concept](../docs/research/review-by-astra-2026-12-31.md), we wrote down [a standard with a number for each check](../docs/foundation-audit.md), and went through every template and block with it. [The report](../docs/audits/foundation.md) has the evidence for each result and says what is still open.

### New

- **Every page of the demos has the colour of its template,** and ten small columns show where it stands. The index says how template, blocks and your own code fit, with four examples. [Why it looks like this](../docs/demos.md#the-look).
- **Blocks are folders with real files.** `bun run add` knows everything before it writes, goes on after a stop, and finds clashes of tables, names and addresses. All blocks fit into all four templates, alone and together. `bun run blocks` lists yours, `diff` compares them with the originals, `uses` says what goes with one, and `data` says what is kept about people and who outside hears what.
- **Three new blocks.** `second-step` asks for six digits from an app after the password, and staff must have it. `mend` shows staff the jobs that got stuck. `keys` stands on its own now, without the example of `public-api`.
- **Seven blocks have pages now,** in both frameworks and both languages: `teams`, `staff` (`/people`), `keys` (`/keys`), `notices` (a bell and `/notices`), `access` (`/mine`), `uploads` (`/uploads`) and `profile`. `bun run states` shows their states without an account or a database.
- **Who may open an account.** `SIGN_UP` names domains and addresses. `bun run staff <email>` makes the first of the staff and says what is still missing.
- **Three numbers for money** (6, 7, 8): what is sure, what is estimated and what is left. Credits can pay for answers when a limit is full.
- **Parts as switches** (7). `features/parts.ts` turns memory, skills, schedules, the team, connections and artifacts off, with their tools, words and pages.
- **The app doesn't own its database any more.** `deploy/database.yml` has an owner for migrations and backups, and a second user that only reads and writes rows. Each daily backup counts only after it came back into an empty database.
- **What each model provider does with your data** is in `shared/ai/PROVIDERS.md` and in the AI templates. Hosts at OpenRouter that train on questions get none.
- **How much one copy carries,** from `bun run load`, and where a template has really run: [hosts](../docs/hosts.md).
- **A license.** The collection is [MIT](../LICENSE) now. `bun run new` puts the notice into `template.notice.txt`, and what you add to your project is yours.
- **Newer packages.** Astro 7.5.4, Vite 8.4.6, AI SDK 7.1.22, Better Auth 1.7.32, TanStack Start 1.170.3, postgres 4.4.0 and PGlite 0.6.4. Astro escapes the attributes of its islands now, and postgres mends a transaction that waited forever after a cancel. Nothing in a template had to change for them. marked 18.4.5 reads markdown more exactly and is 5 KB larger, which the AI apps load after the page.
- **The size limit of `7-ai-agents` is 130 KB now,** so that all 26 blocks fit together. They take about 6 KB, and the template alone has 121.4.
- **The fonts of `2-astro-vanilla` carry their own license,** as the Open Font License asks.

### Safer

- A person who is suspended has nothing working for them any more: no running answer, helper, build, schedule, key or app.
- A link for a new password ends with the next password or address. A new password ends every API key.
- "Don't ask again" ends after 90 days, when the tool changes, or with a click. A tool can ask each time with `confirm_each`.
- What strangers and models wrote is told apart from what the person wrote, also when an app or a flow passes it on.
- Keys of the agent service name their agents and apps, may only read if you say so, and end.
- A withdrawal is done only when the money went back, and money that comes late is caught up.
- Wrong passwords ring above a hundred in an hour.
- Every login asks where it came from. Better Auth stops doing that when a setting is called `TEST`, and we don't let it.
- A test tries every function with the ids of somebody else, and another one takes each guard out and wants that test to fail.
- [Every address and who may come in](../docs/doors.md), and what to do after somebody has seen a secret.

### Faster and quieter

- 21 indexes were missing. Postgres explains every query of the unit tests now, and one that reads a whole table needs a reason.
- `db:migrate` waits its turn at a busy table and lets readers through.
- Clearing up runs once an hour, and a clock with nothing to do stops (7 on Vercel).
- One set of parts for both frameworks in `src/lib`: `Form`, `useChange`, `Sure`, `useCall`. A page goes on where you were, and says "changed" where a colleague was faster.

### What you have to do

**A new project has all of it.** For an old copy:

1. **Migrations.** Ours began again with one file, `0000_start`. Keep yours, and let `bun run db:generate` write one for the new tables. `bun scripts/updates.ts` does that with a database of the last release before every push of ours, with blocks and without.
2. **Settings.** `SITE_URL` needs https in production. 6 and 7 start there only with a model, or with `SCRIPT=on`. New ones: `SIGN_UP`, `TRUSTED_PROXIES` for a server behind two others, and for a server of your own `OWNER_PASSWORD`. `ops` has its own, `OPS_AGENT_*`.
3. **Agents (7, 8).** A tool that reads has to say what it brings (`gives`). `client.tell(task, text, { id, by })`. Update the service before the apps that ask it. A key without the right to read gets less than before, and no key may be called `everybody`. `operations.shape` and `task_groups.hours` are new columns.
4. **Blocks.** `teams` and `uploads` are written anew, with other tables. `bun run blocks diff` shows how far yours are away. `spend`, `settle`, `createKey`, `personOf` and `renameProject` take other values, and the type check finds every place. `staff` needs `second-step`.
5. **Compose.** Files of new projects have a `name:`. Give an old one the name its containers have today before you take ours.
6. **Next.js** refuses `HOSTNAME=127.0.0.1`, because it calls itself without end there.

### Measured

| Template | Lines you own | Words for agents | Packages | Heaviest page (compressed) |
| --- | --- | --- | --- | --- |
| `0-single-html` | 1,093 | 800 | 17 | everything 18.0 KB |
| `1-vite-vanilla` | 1,635 | 979 | 65 | html 4.8 KB, css 4.7 KB, js 1.1 KB, later 1.3 KB |
| `2-astro-vanilla` | 7,669 | 2,538 | 565 | css 12.6 KB, js 8.4 KB |
| `3-astro-react-islands` | 1,996 | 1,291 | 375 | html 8.0 KB, css 4.2 KB, js 60.1 KB, later 0.0 KB |
| `4-react-spa` | 2,777 | 1,643 | 138 | html 0.4 KB, css 4.2 KB, js 99.7 KB, later 11.5 KB |
| `5-tanstack-start-fullstack` | 4,306 | 3,059 | 278 | html 6.4 KB, css 4.3 KB, js 111.0 KB, later 4.8 KB |
| `5-nextjs-fullstack` | 4,326 | 3,432 | 226 | html 10.8 KB, css 4.3 KB, js 188.4 KB |
| `6-ai-chat` | 10,450 | 4,511 | 350 | html 7.0 KB, css 4.7 KB, js 113.9 KB, later 29.1 KB |
| `7-ai-agents` | 20,699 | 7,789 | 409 | html 7.2 KB, css 5.8 KB, js 121.4 KB, later 34.1 KB |
| `8-agent-service` | 14,268 | 2,887 | 305 | no pages |

`bun run images` built all six images, and the races of five of them ran against a real Postgres 17. `2-astro-vanilla` was tried in Chrome, Firefox and WebKit. **Not tried:** a rented server with a domain, many visitors on a paid plan, real accounts at Slack, Telegram, Discord and GitHub, and a person with a screen reader. They stand on [the board](../docs/tasks.md).

## 2026-12-30, every piece says where it stops and how to build on it

`0-single-html` **1.4.4**, `1-vite-vanilla` **1.4.4**, `2-astro-vanilla` **1.3.1**, `3-astro-react-islands` **1.4.4**, `4-react-spa` **1.6.2** and `8-agent-service` **1.10.2**. The other four have it in the versions of the entry below.

We make the first version, and you and your coding agent take it further. That was the idea from the start, and now it is written down and checked.

- **[Blocks, and how to build on them](../docs/blocks.md)** has the rules that make the pieces fit, the way from a block to your own feature, a list of all blocks, and when a new one is finished.
- **Each of the 23 recipes** says what is in it, where it stops, how to build on it and what to keep. The first part is written from the code by `bun scripts/blocks.ts`.
- **Each template** has the same in its `README.md`, and its `AGENTS.md` tells an agent that the project is its own now.
- **Eight of the recipes bring only the server half,** such as `teams` and `staff`. You could find that out only by adding them. Now it is the first line under "Where it stops".
- `bun run add` ends with where to read on.

No code of a block has changed: 285 pieces compared before and after.

**One bug in all ten templates is fixed.** For people who prefer reduced motion, the styles gave every transition 0.01 ms. That is a common snippet, and it switches a transition on for every property of every element. On a busy computer text could stay at the browser's own size: 14 of 408 pages in a test under load. **What you have to do:** in `kit.css` (in the Astro template `styles/overrides.css`), under `prefers-reduced-motion: reduce`, replace `transition-duration: 0.01ms !important` with `transition: none !important`. In `0-single-html` it is in `public/index.html` too.

The numbers are those of the release below.

## 2026-12-30, discount codes, and money that comes later

`5-tanstack-start-fullstack` **1.14.0**, `5-nextjs-fullstack` **1.9.0**, `6-ai-chat` **1.9.0** and `7-ai-agents` **1.11.0**

**New in `bun run add selling`: discount codes.** You make them at Stripe, and a link brings one along: `/buy/pro?code=SPRING`. A wrong code is said on your page, before the payment. A field on Stripe's page is one line in `products.ts`. With 100 % off it works without a payment. [Why Stripe has them and not our database](../docs/selling.md#whose-codes).

**Two mistakes in it,** found with a claimed test account of Stripe. In both, money came and the buyer got nothing, and nobody heard of it.

- **A voucher** that somebody pays days later. The order was deleted as "never paid", because Stripe calls that state `requires_action` and we only waited for `processing`. It happens only when you have switched on such a way to pay, like Multibanco. At Stripe they are off at first.
- **A bank dispute that is faster than the event of the payment.** The order was deleted too, and winning the dispute didn't bring it back.

`stripe listen` now needs `--all-snapshot`, and the recipe says so.

**Tried at the real Stripe:** disputes lost, won and only asked, five months on its test clock with a card that is refused, vouchers, and discount codes. [What it showed](../docs/selling.md#what-the-real-stripe-showed). **Not tried:** a debit from a bank account, and a restricted key.

**What you have to do:** where you have added `selling`, copy `ask` and `TAKEN` in `ask.server.ts` and `look` in `store.server.ts` from the recipe, and the word `waiting`. For the codes also `codeOf`, `buy` and `start`, `Act`, `Buy.tsx`, the page `/buy`, and the words `code` and `badCode`. There is no migration. `STRIPE_KEY` has to read promotion codes.

The numbers are those of the release below.

## 2026-12-30, tried with the real Stripe, and answers that can't stop the agent service

`5-tanstack-start-fullstack` **1.13.1**, `5-nextjs-fullstack` **1.8.1**, `6-ai-chat` **1.8.1**, `7-ai-agents` **1.10.1** and `8-agent-service` **1.10.1**

**A model's answer could stop the agent service** (8). An answer with 100,000 brackets, which a page that the model has read can ask for, kept the server busy for 4 to 5 seconds, and twice as many for four times as long. Six functions read such text: for Telegram, Slack, GitHub, a voice, JSON, and to cut long answers. We tried 29,169 combinations of signs, and now none takes longer than 0.14 seconds.

- **Cutting a long answer lost words** when a fence of code was never closed, and a very long first line of code made parts longer than the channel takes. Both are mended.
- A bracket in front of a link stays outside of it now, as in markdown.

**`selling` against a test account of Stripe** (5, 6, 7). Buying, a gift link, a refused card, withdrawing, refunds, two tabs, and no events at all work as planned. [What it showed](../docs/selling.md#what-the-real-stripe-showed):

- When Stripe lists no payment for a refund, that is an error now. Before, the plan ended, no money went back and nobody heard of it.
- The page of a purchase says that it has ended. It said "Not paid yet" after a refund.

**A browser test that failed once without a reason** (5, 6, 7). Playwright waits 5 seconds for `::1` before it tries `127.0.0.1`, and our test gave up after 5. The tests ask `127.0.0.1` now. What kept the first address silent, we don't know.

**Tried:** the real payment page of Stripe with its test cards, in the TanStack template. **Not tried:** money that arrives days later, the end of a dispute, a renewal after a real month, and a restricted key.

**What you have to do:** in projects with the agent service, copy `src/lib/answer.ts`, `src/features/channels/format.ts` and `chat/markdown.ts`. Where you have added `selling`, copy `paymentsOf` in `ask.server.ts` and `Bought` in `Purchase.tsx` from the recipe, with the word `ended`.

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `8-agent-service` | 13,723 | 2,511 | 311 | the same as below |

The others have the numbers from below.

## 2026-12-30, selling with Stripe, and knowing when something breaks

`5-tanstack-start-fullstack` **1.13.0**, `5-nextjs-fullstack` **1.8.0**, `6-ai-chat` **1.8.0**, `7-ai-agents` **1.10.0** and `8-agent-service` **1.10.0**

**New: `bun run add selling`** (5, 6, 7). A course, a plan or credits, paid once, monthly or yearly, as a gift, and without an account. Stripe takes the money on its own page. What is for sale is one entry in `products.ts`.

**New: `bun run add access`,** the piece under it: who may use what, until when, and how much of it. It knows nothing of payments. A gift, a trial or somebody from the staff gives the same rights. It takes the place of `credits`.

**New: `faults`, `watch`, `history` and `agreed`.** A new kind of error is told once. A question that must have no answer, such as "paid and no access", is asked by the clock. Who did what to whom stands in one place, and so does who agreed to which words.

- **In the chat and the agents a plan raises the limits** (6, 7). `limitsOf` gets the database for that, and `access` puts the plan in.
- **An event of Stripe only says where to look.** The app asks how things are, and also when no event ever comes.
- **The button to withdraw** that the EU wants since June 2026 is there, without an account. Unused and within 14 days, the money goes back by itself.
- **The detective of the agent service** reads errors and wrong answers of an app too, not only late jobs (8).
- `ai` counts with `access` now, `webhooks` lends its "only once" to others, and `staff` writes into `history`.

**Two mistakes in the log, mended in all five** (`src/lib/log.server.ts`). It leaves out what a visitor typed when a query fails. With 40,000 empty lines in that text the server stood still for 0.3 seconds, and twice as many take four times as long. After a line like `   at …` it also wrote down the rest. **Take over this file in projects you have.**

**Tried:** all 23 recipes together in a new project of each framework, 446 tests of functions and 304 in a real browser. Buying, a gift, withdrawing and a failed card in all four templates, with a stand-in for Stripe. 40 buyers at once on Postgres 17, while their cards fail and work again: everybody ends with what Stripe says. That test found two checkouts open for one person, in 5 of 15 runs, now in none. More than 40 rules taken out one by one, and a test noticed each. **Not tried: the real Stripe.** Sell nothing before you have bought something in a test account.

**What you have to do:** copy `log.server.ts`. In 6 and 7, code of yours that calls `limitsOf(userId)` now says `await limitsOf(db, userId)`. A project that has `credits` keeps it. `access` has other tables, so moving over is a change of yours.

Why it is built this way: [Selling](../docs/selling.md), [D31](decisions.md).

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,666 | 2,337 | 277 | the same as below |
| `5-nextjs-fullstack` | 3,699 | 2,729 | 226 | the same as below |
| `6-ai-chat` | 9,319 | 3,733 | 353 | the same as below |
| `7-ai-agents` | 19,616 | 6,909 | 416 | the same as below |
| `8-agent-service` | 13,692 | 2,511 | 311 | the same as below |

## 2026-12-29, "No" in the calendar doesn't cancel a booking

`5-tanstack-start-fullstack` **1.12.1**, `5-nextjs-fullstack` **1.7.1**, `6-ai-chat` **1.7.1** and `7-ai-agents` **1.9.1**

The first bookings through a real mail service, Resend, into a real Gmail. Gmail shows them as a card with Yes, Maybe and No, and a cancelled one as cancelled. Two things came out:

- **"No" on that card never reaches the app** (`booking`). The guest believes to have cancelled, and the time stays taken. The mail to the guest now says so, above the link that does cancel.
- **Gmail puts nothing into the calendar for a sender it doesn't know,** also not after "Yes", only after "Add to calendar". The recipe says what that means for you and for your guests.

**Tried:** booked, moved and cancelled with the code of the template over HTTP, and booked in Hungarian over SMTP. Gmail showed the card each time. **Not tried:** whether an added entry moves by itself in Google Calendar, a sender with a domain of its own, and Outlook.

**What you have to do:** in a project with `booking`, take over the sentence in `guest.booked` of `src/words/booking-mails.ts`.

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,656 | 2,327 | 277 | the same as below |
| `5-nextjs-fullstack` | 3,689 | 2,719 | 226 | the same as below |
| `6-ai-chat` | 9,303 | 3,702 | 353 | the same as below |
| `7-ai-agents` | 19,600 | 6,878 | 416 | the same as below |

## 2026-12-29, booking a time, and anything that only one can have

`5-tanstack-start-fullstack` **1.12.0**, `5-nextjs-fullstack` **1.7.0**, `6-ai-chat` **1.7.0** and `7-ai-agents` **1.9.0**

**New: `bun run add booking`** (5, 6, 7). Visitors pick a free time without an account and without scripts. Both sides get a mail with an entry for their calendar, the guest also a link to move or cancel and a reminder a day before. Staff see what is coming up, close times, and say yes or no where they want to. What can be booked is one entry in `offers.ts`.

**New: `bun run add holds`,** the promise under it: while it is yours, nobody else gets it. For tools, rooms, homes and places too, several of a kind and several things together. The database refuses what overlaps, however many people click.

- **No calendar account.** The app decides, the calendar shows. An appointment entered in the calendar blocks nothing in the app yet.
- **Nothing that somebody typed reaches a stranger by mail,** and nobody can fill the calendar with a script: a flood waits for a yes.
- **Mails can carry a calendar entry** (`calendar` in `sendMail`), over Resend and SMTP.
- **`bun run add` brings SQL that Drizzle has no word for,** as a migration of its own.
- `forms` shares two small files with `booking` now. It does the same as before.

**Tried:** all 18 recipes in new projects of both frameworks, and `booking` with `smtp` in 6 and 7, each with its browser tests. 50 people who want the same hour on Postgres 17: one gets it. The mail in Apple Mail and in Gmail: one file, right time. A test fails when the rule in the database is missing. **Not tried:** a real mail service, so also not the card with yes and no in Gmail, and Outlook.

**What you have to do:** nothing. A project that already has `forms` or `smtp` keeps its version. To add `booking` to an older project, copy `mail.server.ts`, `scripts/add.ts` and the recipes from the new version first. If it has `smtp`, take over the lines for `calendar` in `smtp.server.ts` by hand, or the mails go out without the entry.

Why it is built this way: [Booking](../docs/booking.md), [D30](decisions.md).

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,656 | 2,327 | 277 | the same as below |
| `5-nextjs-fullstack` | 3,689 | 2,719 | 226 | the same as below |
| `6-ai-chat` | 9,303 | 3,702 | 353 | the same as below |
| `7-ai-agents` | 19,600 | 6,878 | 416 | the same as below |

## 2026-12-28, the agent for alarms, tried with a real model

`8-agent-service` **1.9.0**, `5-tanstack-start-fullstack` **1.11.1**, `5-nextjs-fullstack` **1.6.1**, `6-ai-chat` **1.6.1** and `7-ai-agents` **1.8.1**

**New: `bun run faults`** (8) asks your model about eleven made-up faults and compares the answers: a service that was down, a wrong key, a used-up quota, a full disk, a mistake in the code, an error text that gives orders. Once through costs about 6 cents. Run it after a change of the model or of the words in `agents/detective`.

- **The last version was right in 28 of 28 answers** of Claude Sonnet 5.6. We wrote the faults and changed the words after reading earlier answers, so real alarms will be harder.
- **An error of the mail service says why** (5, 6, 7): `The mail service answered 429 (daily_quota_exceeded)`. The sentence beside it can name a person, so it stays out of the log.
- **The app says how often a job was tried** (recipe `ops`). Never tried means that the clock has stopped.
- **Answers for a person on a phone:** about 40% shorter, and without the inner names of repairs.
- The recipe `ops` shows how to try given-up jobs again by hand, with one line.

**Browser tests clean up after themselves** (5, 6, 7). In a project with a `tests/e2e/seed.ts`, each run left a database of 40 MB in the temporary folder.

**Tried:** the whole way from a form on another website to a line in a chat, with the real model, and [emulate](https://github.com/vercel-labs/emulate) as Resend and Slack. A mail service that was down was solved after about two minutes, one that refused the sender went to a person with the reason after one. All of it cost about $0.82. **Not tried:** real accounts at a mail or chat service.

**What you have to do:** nothing. A project that already has `ops` keeps its version, and works with the new service.

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,641 | 2,324 | 277 | the same as below |
| `5-nextjs-fullstack` | 3,674 | 2,716 | 226 | the same as below |
| `6-ai-chat` | 9,288 | 3,699 | 353 | the same as below |
| `7-ai-agents` | 19,585 | 6,875 | 416 | the same as below |
| `8-agent-service` | 13,665 | 2,511 | 311 | no pages |
## 2026-12-28, forms for all your websites, and alarms that an agent looks into

`5-tanstack-start-fullstack` **1.11.0**, `5-nextjs-fullstack` **1.6.0**, `6-ai-chat` **1.6.0**, `7-ai-agents` **1.8.0** and `8-agent-service` **1.8.0**

**One app for the forms of many websites.** `bun run add forms` now also takes forms from websites without a server of their own. Each is one line: its address, who gets the messages, the language, how many days they stay. The form is plain HTML with any fields, works without scripts, and brings the visitor back to the page they came from. A page elsewhere that copies the form only fills the spam shelf.

**New: `ops`, an agent that looks into alarms.** When a job is late or was given up, the app hands the alarm to the agent service. There the new flow `incident` looks at the app, asks the new agent `detective` for the cause, does a repair from the list of the app, and looks whether it helped. You hear once how it ended.

- The app keeps the deadline, not the agent: after 30 minutes, or 10 when the agent can't be reached, a person hears of it anyway.
- The agent can't do anything that isn't on the list, and can't send anything along. The first repair on it tries failed jobs again.
- The model sees no address of a visitor, no message and no key.

**Alarms also by mail:** `ALARM_TO`, beside the chat or instead of it. One way that works is enough.

**Tried:** all 16 recipes in a new project of each framework with their browser tests, and the whole way from a form on a static page to the line in a chat, with separate programs and a mail service that was down: 71 seconds, one mail. **Not tried:** a real model as the detective, and real mail or chat services.

**What you have to do:** nothing. A project that already has `forms` or `jobs` keeps its version. `bun run add` sees the difference and stops.

Why it is built this way: [Building blocks](../docs/building-blocks.md), [D29](decisions.md).

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,633 | 2,324 | 277 | the same as below |
| `5-nextjs-fullstack` | 3,666 | 2,716 | 226 | the same as below |
| `6-ai-chat` | 9,280 | 3,699 | 353 | the same as below |
| `7-ai-agents` | 19,577 | 6,875 | 416 | the same as below |
| `8-agent-service` | 13,656 | 2,481 | 311 | no pages |

## 2026-12-28, features you can add

`5-tanstack-start-fullstack` **1.10.0**, `5-nextjs-fullstack` **1.5.0**, `6-ai-chat` **1.5.0**, `7-ai-agents` **1.7.0** and `8-agent-service` **1.7.3**

**`bun run add <name>`** puts a tested feature into a project (5, 6, 7): code, tables with their migration, settings up to the container, words in both languages, pages and browser tests. It finds out by itself what else the feature needs, shows everything first with `--dry-run`, and changes nothing at all when a file is in the way.

- **New: `forms`.** A contact page and an inbox for staff. A message is saved together with the plan to mail it, so none gets lost when the mail service is down. It works without scripts. What looks like spam waits on a shelf instead of disappearing.
- **New: `smtp`.** Mail through any provider or your own server, with the same three settings.
- **New: `credits`,** taken out of `limits`, which now also counts visitors without an account.
- **`jobs` is a different one.** It tries for three days instead of two hours, says when something is late or was given up, and has a clock for your own server, for Vercel and for any service that can call an address. Three faults are gone: a server whose clock was ahead found no work, a request that hung could be done twice, and a new version could use up the tries of an old one.
- **`agents` finally reaches the projects.** The recipe for an agent beside an app was in our folder, but nobody got it with a template (since 24 December).

**Settings that never reached the container** (6, 7, 8): `MODEL_WINDOW`, the three for Vercel Sandbox, the addresses of a Telegram or GitHub server of your own, and in 7 the GitHub settings for everybody without the sandbox of `deploy/`. `src/server/env.test.ts` compares both lists from now on.

**No more waiting for each other** (7, 8). When somebody wrote a message at the very moment a stopped answer ended, the database could stop one of the two after a second. A channel then sent the message again, so nothing was lost, but a person in a browser could get an error. `features/tasks/race.test.ts` hits this moment every time, and 80 runs with 25 people and four servers had no error left.

**Also:** a mail can say where the answer goes (`replyTo`), and a `tests/e2e/seed.ts` fills the database before the browser tests.

**Tried:** all 15 recipes together in a new project of each framework, 112 and 108 browser tests. Both servers got 71 messages at once while the mail service failed: the visitor waited 20 ms, exactly 60 mails went out, each once, and one alarm came. The form also ran as a container with a read-only disk, and SMTP from both built servers. **Not tried:** a schedule on Vercel itself, and a real SMTP provider.

**What you have to do:** nothing for the templates. A project that already has the old `jobs` recipe keeps it: `bun run add` sees that its files are different and stops. The new table has other columns, so moving over is a change by hand.

Why it is built this way, and what we didn't take: [Building blocks](../docs/building-blocks.md), [D28](decisions.md).

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,633 | 2,324 | 277 | html 6.6 KB, css 3.6 KB, js 111.1 KB, later 4.7 KB |
| `5-nextjs-fullstack` | 3,666 | 2,716 | 226 | html 10.6 KB, css 3.6 KB, js 188.1 KB |
| `6-ai-chat` | 9,280 | 3,699 | 353 | html 7.0 KB, css 4.1 KB, js 113.8 KB, later 23.9 KB |
| `7-ai-agents` | 19,576 | 6,875 | 416 | html 7.1 KB, css 5.1 KB, js 121.2 KB, later 28.9 KB |
| `8-agent-service` | 13,548 | 2,442 | 311 | no pages |

## 2026-12-27, the tenth template

`2-astro-vanilla` **1.3.0**

The faults that the entry below left open, repaired. Each began with a test that failed, and Firefox and WebKit ran too.

- **Shared links show a picture**, 1200 by 630. A case study shows its cover, every other page the picture that `share` in `content/site.json` names.
- **Browsers no longer keep a missing file for a year.** Caddy, Vercel, Cloudflare and Netlify said so, and only nginx did it right. A real nginx and a real Caddy ran with the new settings, and `pnpm smoke` now checks it on any host. A missing `.md` address gave visitors the source of the 404 page. It is a page now, except on Cloudflare and Netlify, where we haven't tried it.
- **`trailingSlash` is gone from `content/site.json`.** With `never`, every link was a redirect, canonical addresses pointed at one, and the weight budget checked nothing but the 404 pages. [Why there is no such setting](../templates/2-astro-vanilla/docs/decisions/0005-url-language-and-trailing-slash-scheme.md).
- **The weight budget fails when it doesn't find a page**, whatever the reason.
- **Photos come at their own full width.** One with 1,536 pixels was offered at 1,200 at most.
- **A link to a draft is named before a release,** with its file. Until now the build stopped without saying where the link was.

**Not in it:** a contact form, which needs a server or a service, and a store for photos outside of git. `pnpm media:push` still writes into the project.

**What you have to do:** put `"share"` with a media id into `content/site.json`, take `trailingSlash` out, and run `pnpm hosting`.

| Template | Lines you own | Words for agents | Packages | Home page, compressed |
| --- | --- | --- | --- | --- |
| `2-astro-vanilla` | 7,668 | 2,398 | 562 | css 12.6 KB, js 8.5 KB |

## 2026-12-27, nine templates under attack

`0-single-html` **1.4.3**, `1-vite-vanilla` **1.4.3**, `3-astro-react-islands` **1.4.3**, `4-react-spa` **1.6.1**, `5-tanstack-start-fullstack` **1.9.2**, `5-nextjs-fullstack` **1.4.2**, `6-ai-chat` **1.4.3**, `7-ai-agents` **1.6.2** and `8-agent-service` **1.7.2**

Four reviewers tried to break the templates in copies: the accounts and data, running them on a server, the static ones, and the two with Astro. A fifth look went over flows and calls in the agent service. Nearly every repair began with a test or a trial that failed. Most faults needed time to show: a session after a week, a tab after a deployment, a backup after an update.

**Accounts and data** (5, 6, 7)

- Next.js signed everybody out seven days after they had signed in, also those who came every day. Pages moved the end of the session on in the database but couldn't send the cookie. Now `api/session` moves both (5 Next.js).
- After a deployment, an open tab couldn't book or cancel until somebody reloaded it. It now loads its page again by itself (5 Next.js).
- `redirect()` and `notFound()` inside `change` were swallowed (5 Next.js).
- The server checks a new account like the form does. A name could be empty or 100,000 letters long when somebody went around the form.
- The page that confirms an address says to do it only if you made the account yourself.
- **New recipe:** [people who change their name or email address](../shared/fullstack/blocks/profile/README.md). The old address has to agree first.

**On a server** (5, 6, 7, 8)

- A dump from before an update couldn't be restored. Now `restore /backups/Mon.dump` in the backup container does it, all or nothing, and a damaged dump changes nothing.
- A backup that failed was silent, and the next try came a day later. Now it says so and tries again in ten minutes.
- A server without its settings started and answered every visitor with an error. Now it stops and names what is missing (5, 6, 7).
- Bun hung up on requests that took longer than about ten seconds, without a word in the log (5 TanStack, 6, 7).
- `DATABASE_CONNECTIONS` never reached the container (5, 6, 7), and a visitor waits ten seconds for a database that is gone, not thirty.

**The React app** (4)

- After five quiet minutes a session that had ended led nowhere: every button just failed. Now the login comes.
- A change made without a connection waited in silence and was sent later, even after "Cancel". Now it says that there is no connection.
- A machine that somebody else has just taken leaves the list, and fields that the API refuses are marked.
- An error page had two `<main>` elements, and an address with a dot in it was a 404 on Vercel.

**Static pages** (0, 1, 3, 4)

- Browsers were told to remember a missing file for a year, on Vercel and Cloudflare. That is a day now. Files that exist come as fast as before.
- A Docker build never saw `SITE_URL` or `VITE_API_URL`, so canonical links and the sitemap led to `your-site.example` (1, 3, 4).
- On your own server `/about/` was a 404. It leads to `/about` now, as on the other hosts.
- Opening a card from a link overwrote your own (0). A quote in a word broke the head of a page, and a report folder became a public page (1).
- Two machines with one id gave a page the wrong price with only a warning. Now the build stops. Buttons wait for React, and the form is there before a deployment can take its code away (3).
- "Back" could bring a page in the old colours after the theme was changed (1, 3, 4, 5, 6, 7).

**Flows and calls** (8)

- **A yes counts for what the person saw.** When the amount in a question changed, an old yes still counted.
- **No second payment after a stop.** The same words sent again got a new key, so a service that looks at such keys would have paid twice. The key stays now, and a step that may have happened already asks a person.
- A call forgets nothing that happened while its line was broken, says an answer again once when the provider fails, ends with its task, and its last words are in the books.

**Known, not repaired:** `2-astro-vanilla` has findings of its own, see [below](#open-in-2-astro-vanilla). Astro brings `svgo` with packages that `bun audit` warns about (3). They only shrink your own icons during a build, and there is no version yet that fits.

### Open in 2-astro-vanilla

A missing file is remembered for a year there too. The weight budget checks only the 404 pages when `trailingSlash` is `never`. A photo never gets its own width as a size. The content check misses a link to a draft, and then the build stops. Shared links have no picture.

**What you have to do:** build the containers anew (`up -d --build`). No migration. In a flow, take the fields of `approve` from steps, not from the clock, or it asks for ever. Give a new attempt at a `once` step other words.

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `0-single-html` | 1,046 | 660 | 17 | everything 17.2 KB |
| `1-vite-vanilla` | 1,488 | 839 | 65 | html 4.8 KB, css 4.0 KB, js 1.1 KB, later 1.4 KB |
| `3-astro-react-islands` | 1,844 | 1,151 | 393 | html 8.0 KB, css 3.5 KB, js 60.1 KB, later 0.0 KB |
| `4-react-spa` | 2,608 | 1,503 | 138 | html 0.4 KB, css 3.5 KB, js 99.9 KB, later 11.4 KB |
| `5-tanstack-start-fullstack` | 3,631 | 2,272 | 277 | html 6.6 KB, css 3.6 KB, js 111.1 KB, later 4.7 KB |
| `5-nextjs-fullstack` | 3,664 | 2,664 | 226 | html 10.6 KB, css 3.6 KB, js 188.1 KB |
| `6-ai-chat` | 9,278 | 3,640 | 353 | html 7.0 KB, css 4.1 KB, js 113.8 KB, later 23.9 KB |
| `7-ai-agents` | 19,574 | 6,818 | 416 | html 7.1 KB, css 5.1 KB, js 121.2 KB, later 28.9 KB |
| `8-agent-service` | 13,548 | 2,442 | 311 |  |

## 2026-12-27, what real models did with the computer, a flow and a call

`8-agent-service` **1.7.1** and `7-ai-agents` **1.6.1**

The day's first release had seen only stand-ins. So we gave Claude Sonnet 5.6 a task at the computer and a flow, each twice, and called an agent three times through `gpt-realtime-2.1-mini`, with a sentence from a file. Everything came to a right end at the first try, except for one call that had only silence after its question. All of it cost 33 cents. [The computer](../docs/research/ai/23-computer.md#what-the-first-real-model-found), [the calls](../docs/research/ai/25-voice.md#tried).

**Repaired**

- After scrolling, many websites were missing from the list that an agent reads instead of the screen, among them Wikipedia. The agent then bought pictures of plain text (7, 8).
- Paragraphs ended after 400 letters without a word about it. Now it is 2,000, with a mark (7, 8).
- `wait` gives up once nothing has moved for 8 seconds, instead of after 20 (7, 8).
- The terminal repeated all steps of a flow each time it woke up (8).
- It showed only `computer`, and now also what it does: `type paperweight, key Return` (7, 8).
- The example flow `briefing` listed its sources twice (8).

**Not proven:** a person in a call, and Hungarian. A model at the computer when something goes wrong. Everything else from the entry below.

**What you have to do:** if you use the runner with `SANDBOX_KIND=desk`, build it anew.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `7-ai-agents` | 19,537 | 121.0 KB |
| `8-agent-service` | 13,488 | |

## 2026-12-27, agents you can call, with a computer of their own and steps that never change

`8-agent-service` **1.7.0**, `7-ai-agents` **1.6.0** and `6-ai-chat` **1.4.2**

**Call an agent** (8). With `CALL_MODEL` the page of `bun run watch` gets a button "Call". A voice model talks at once and hands every request to the agent as an ordinary task. Hanging up stops no work, a yes is given on the screen only, and a call goes on when its server dies in the middle. The sound goes straight from the browser to the provider, so our server needs no media server. Voice messages in Telegram work too, with a service or with a server of your own. [Who offers what, and why the voice is only a front](../docs/research/ai/25-voice.md).

**A flow: code decides what comes next** (8). For work whose steps you know, `flow.ts` takes the place of `agent.md`. It has four steps: ask an agent, ask a person, do something once, wait. Each is a row in the table that the engine has anyway, so there is no workflow engine, no new table and no new address. We looked at seven engines and at XState first. [Why it became this](../docs/research/ai/24-workflows.md).

**A computer with a screen** (8). With `SANDBOX_KIND=desk` an agent gets a Linux desktop in its sandbox. It reads what programs tell screen readers and does up to twenty steps in one call, so any model can use it, also one without eyes. A person can watch and take over. [How fast it is, and what the first complete run found](../docs/research/ai/23-computer.md).

**Comments on GitHub** (8). `@agents what is missing here?` in an issue is a task, and the answer comes back as a comment. Only in private repositories, and only from people on your list.

**Sandboxes on E2B** (7, 8), in its cloud or on a server of your own, next to our runner and Vercel. [Which one for whom](../templates/8-agent-service/deploy/SANDBOX.md#which-one).

**Repaired**

- `SANDBOX_RUNTIME` and `SANDBOX_HOSTS` from `deploy/.env` never reached the runner (7, 8). Whoever had set them ran with the defaults.
- `look_at` can look at a JPEG too (7, 8).
- The service starts from 1,120 KB instead of 1,392. A library had brought its messages in fifty languages along (8).

In 6 only the code for speech moved, so that 8 can use the same files.

Three tests failed on a computer with too much to do (4, 5, 6, 7, 8). Two of them ran ahead of the page, one had too little time. The two passed 96 times in a row afterwards, most of them with five suites side by side. No new versions for 4 and 5: only the test changed.

**Not proven:** no real voice model, no real GitHub, no E2B and no Kata has seen this yet, only stand-ins. The same goes for a real model at the computer or in a flow. The computer hasn't run in gVisor.

**What you have to do:** 8 has two migrations, which only add. If you use the runner for sandboxes, build it anew.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `6-ai-chat` | 9,241 | 113.6 KB |
| `7-ai-agents` | 19,530 | 121.0 KB |
| `8-agent-service` | 13,447 | |

## 2026-12-26, agents see the pages they build

`7-ai-agents` **1.5.0** and `8-agent-service` **1.6.0**

**A browser in the sandbox** (7, 8). Until now the factory built pages and nobody in it ever saw one. With `SANDBOX_KIND=web` the builder opens the page it has changed, uses it, reads its errors and looks at it, and so does the reviewer. [What we tried, and why it works this way](../docs/research/ai/22-browser-computer-sandboxes.md).

- **Browser tests of your project run in the check.** The 70 of `1-vite-vanilla` pass in the sandbox, in 60 seconds and without a download.
- **`look_at` shows a picture to the small model that sees** and gives the agent words. So the conversation carries no pictures, and an agent whose model has no eyes can build pages too.
- **The walls stay as they were.** No address outside can be reached, and the browser has no rights. Chromium also ran in gVisor, on arm64.
- The image has 1.2 GB instead of 0.4, so it is a choice and not the default.

**On Vercel, a program that an install leaves running loses the network** when the install ends (7, 8). Before, it kept it until the next command.

**Research, nothing built:** more than twenty other sandboxes, [which chat comes next](../docs/research/ai/20-channels.md#which-one-next), and whether an agent should drive a computer.

**Not proven:** what a real model does with the browser. The image on Vercel Sandbox, where only a stand-in answered. gVisor with our own runner around it.

**What you have to do:** nothing, if your agents build no pages. Otherwise put `SANDBOX_KIND=web` into `deploy/.env` and build the runner anew. No migration.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `7-ai-agents` | 19,237 | 121.1 KB |
| `8-agent-service` | 10,227 | |

## 2026-12-25, a chat in Slack, and the factory on hard tasks

`8-agent-service` **1.5.0**, and `5-tanstack-start-fullstack` **1.9.1**, `5-nextjs-fullstack` **1.4.1**, `6-ai-chat` **1.4.1** and `7-ai-agents` **1.4.1**

**A chat in Slack** (8). The same as Telegram: messages become tasks, answers come back, questions have two buttons. We looked at what Vercel Labs has before writing it. The Chat SDK reads and writes Slack for us, and our tables remember what came in, because the SDK alone lost messages while the database was away. [What we looked at, and what we use](../docs/research/ai/21-vercel-labs.md).

- Another agent then attacked it and found six faults, such as a picture in an answer that Slack would have opened by itself. All are repaired and tested.
- Slack only loads when its token is set, and the server starts from 1,349 KB. The price is in the packages: an installation without the tools for development has 184 now and had 73 before, because Vercel's adapter brings Slack's own libraries and the whole Chat SDK. None of them is in the container, which only gets the built files. Whoever doesn't want Slack takes out `@chat-adapter/slack`, `slack.server.ts` with its test and the lines in `main.ts`.
- `src/features/channels/` is no longer about Telegram only, so a third channel is one file.

**The whole factory on hard tasks** (8). Four tasks in a real project with Claude Sonnet 5.6. One agent alone passed all hidden tests, and in two of the four the reviewer still found a real fault that no test had seen. It cost 1.2 to 3.5 times as much, $3.29 for all runs together. [The numbers](../docs/agent-architecture.md#6-put-together).

- **After the last try your check decides.** Before, a change that passed everything was thrown away when the reviewer was never content. Now it comes out, and what the reviewer says stands on top of the report.
- **We were wrong about one number.** In 1.4.0 we wrote that one agent missed a hidden test. The test was at fault, and no solution could have passed it.

**`research` no longer takes half a word for proof** (8). "The yard said it can" counted as proven when the page says "it can't". The factory's reviewer found that too.

**The sandbox** (7, 8)

- **On Vercel, writing a file no longer cuts the network** of an install that is still running. The factory's reviewer found this one.
- **Programs start in `/tmp` too.** Many installers want that.

**An early click on "Sign out" is no longer lost** (5, 6, 7). In the moment before the scripts of a page run, the button could already be clicked and nothing happened. At a shared computer somebody could walk away and still be signed in. It now waits like every other button. A browser test that failed once in 40 times showed it.

**When the tables are missing,** the server says so in one sentence and which command makes them (8).

**Not proven:** Slack and Telegram themselves, for which a stand-in answered in our tests. The repair for Vercel Sandbox ran only against a stand-in too.

**What you have to do:** build the runner for sandboxes anew (`up -d --build`). No migration. For Slack, the README of 8 has the settings and the manifest of the app.

## 2026-12-25, a day with a real model, and a chat in Telegram

`6-ai-chat` **1.4.0**, `7-ai-agents` **1.4.0** and `8-agent-service` **1.4.0**

**The engine had only met a script until now.** This time Claude Sonnet 5.6 built, searched and wrote in it for $4.88, and we read what LangGraph, Mastra, the OpenAI SDK, Symphony, open-swe and others have that we didn't. [What it did, and what came of it](../docs/research/ai/19-real-models.md).

**The books** (6, 7, 8)

- **What somebody cost stays in the books** when their account is deleted. A call whose server died is in there too.
- **Each row says more:** tokens spent on thinking, and in 7 and 8 which agent and which caller it was for. A paid search counts against every limit, like a call of a model.
- **A budget no longer ends in silence.** Whoever works with tools always has enough put aside for a last answer (7, 8).
- **`bun run costs --by agent,model`** adds it up (8). Each task shows its tokens, and `why` says what ended it early.

**What happened** (8)

- **Traces of each answer with the steps of its helpers** go to Langfuse, Grafana or any other service that speaks OpenTelemetry. Only numbers and names leave.
- `KEEP_DAYS` deletes old tasks. Their costs stay.

**The order of things** (7, 8)

- **A file that is changed and then read in one answer is read after the change.** Before, reading went first and gave the old one.
- **What you write right after a stop is a new question.** Before, it went to the answer that was just ending, and nobody replied.
- **An id belongs to one call for the whole conversation,** also after notes have replaced its beginning. Otherwise an old question could have said yes to a new call.

**Teams and the factory** (8)

- **`research` begins with one agent** and lets others in only for what nobody has looked for. On six questions with traps it got everything right for a third less than the team before it.
- **`factory --again <branch>`** goes on where a branch is, with your remark. `--issue 12` takes the task from GitHub, `--accept <folder>` adds checks that the builder never sees, `--red` says that the check may fail at the beginning. New tests have to fail on the old code.
- **`together`** builds a list of tasks side by side and joins them one by one, with your check after each.
- **A sandbox has 4 GB and says when memory ran out.** With 2 GB the tests of a real project were killed without a word (7, 8).

**A chat in Telegram** (8). Your messages become tasks, answers come back, and a question comes with two buttons for yes and no. It works on a laptop without an address, and with any number of servers behind one. [Why it is built this way](../docs/research/ai/20-channels.md).

**Then two agents who hadn't written it attacked it.** They found 18 faults, and repairing them showed one more. The heaviest: an old question that could say yes to another call, a file that whoever reads the change never saw, and messages that were lost while the database was away. Each repair has a test. The lists are in the two reports above.

**Not proven:** the whole factory on hard tasks with a real model, `research` in its last version, and Telegram itself, for which a server of ours stood in.

**What you have to do:** run the migration, there is one in each of the three. In 8 a team that is in progress during the update starts anew, because the words of its steps have changed. `factory` now stops when the check of your project already fails, unless you say `--red`.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `6-ai-chat` | 9,223 | 113.7 KB |
| `7-ai-agents` | 19,190 | 121.0 KB |
| `8-agent-service` | 9,747 | |

## 2026-12-25, a model that misbehaves

`6-ai-chat` **1.3.0**, `7-ai-agents` **1.3.0** and `8-agent-service` **1.3.0**

**Until now a single busy moment at the provider ended an answer or a whole task.** We read the code of eve, Hermes, pi, Gastown and others for what they learned from real use, and let a badly behaved model loose on our engine. [All 59 details](../docs/research/ai/18-small-details.md), with what came of each.

**The call of the model** (6, 7, 8)

- **Busy, broken off, silent or empty: it tries again,** three times at most, and each try counts against the limits. A wrong key or a refusal ends at once.
- **A conversation that is too long is written as notes and goes on.** Before, it was stuck for good.
- **A tool that doesn't exist, broken JSON, two calls with one id:** the model hears about it and goes on. Before, the task ended as done, or crashed.
- **When the money is gone, the model still says what it has** (7, 8).
- **Claude keeps instructions and tools in a cache entry of their own.** The next conversation reads them from there, and so does a helper of the same kind.

**The server** (7, 8)

- **A deployment no longer counts as a crash.** The server gives its tasks back before it stops.
- **Stop means stop,** also in the middle of several tools, and no helper begins afterwards.
- **One caller with 500 tasks no longer makes the others wait.**

**Teams** (8)

- **`research` sends a wrong quote back to the researcher once,** compares whole words, knows links and footnotes in a page, and keeps a fifth of the money for the one who writes.
- **`factory` runs your check before it starts,** and once more when it fails. What didn't get ready lies on a branch, and it never overwrites one.
- **A team that ran out of money goes on** when you start it again with more. At the end it says what it cost. Started again after a crash, it doesn't pay twice for an answer it has taken.
- **`swarm --name mine` keeps the lines that are done** when you add more to the list. Without a name another list is another swarm.

**Safety**

- **`agent yes <id>` only shows what is open.** You say yes to one question by its own name, `task/call`, so none slips in between (8).
- **A question shows characters that nobody sees,** and long gaps that push the rest out of sight (7, 8).
- **A link says where it leads** when its words don't (6, 7, 8).

**Then agents who hadn't written it attacked the new code, three times.** They found 24 real faults, from a yes that reached two questions to a warning of git that threw away paid work. All are mended, nearly all with a test that fails without the change. [The heaviest ones](../docs/research/ai/18-small-details.md#6-our-own-new-code-read-by-somebody-else).

**What you have to do for `8-agent-service`:** each tool in an agent's folder needs `gives`, also when it is `[]`. Production needs the key of a model, or `SCRIPT=on` to try it without one. A task of a team that is in progress during the update starts anew. There is one more end for a task: `refused`.

Each of the three has a migration. It adds an index, and in 7 and 8 also a column that counts how often a server died with a task.

**In `1`, `3`, `4`, `5`, `6` and `7`** the check of the weight could wait for ever on a busy computer, because the signal that ends its server got lost. It asks again now, each second.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `6-ai-chat` | 9,029 | 113.7 KB |
| `7-ai-agents` | 18,937 | 121.0 KB |
| `8-agent-service` | 8,032 | |

## 2026-12-25, deleting an account that still has something open

`5-tanstack-start-fullstack` **1.9.0**, `5-nextjs-fullstack` **1.4.0**, `6-ai-chat` **1.2.1**, `7-ai-agents` **1.2.2** and `8-agent-service` **1.2.1**

**An account could be deleted while its person had one of the machines.** The loan went with it, and the studio no longer knew who to ask. A loan that had begun could be cancelled too, with the same result.

- **While a machine is out, the account stays** (5). The page says until which day. The server refuses as well, for a page that was opened before the loan began.
- **Bookings ahead are cancelled with the account** (5). The page says how many before anybody presses the button, and the days are free again.
- **A loan can be cancelled until the day before** (5). From the day of collection the list says "You have it" in the place of the button.
- **The database keeps the promise.** `reservations` no longer goes with its person by itself, so a booking from another tab at the last moment keeps the account too.
- **For your own project:** pass `beforeLeaving` to `authOptions` in `auth.server.ts`. It clears what may go and says what has to be settled first, such as an open invoice or a team without another owner.

**In the AI apps, deleting an account in the middle of an answer blocked money in the limit that everybody shares** (6, 7), until that limit started again, and the real cost was never counted. Done on purpose and often, it would have closed the app for everybody. The row for that money now stays, without a name, and the next call clears it.

The list of bookings also fits on a phone in Hungarian. Before, people had to swipe to find the button.

**Each of the five has a migration.** While it runs, the version before it refuses to delete an account that has bookings. Nothing gets lost.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `5-tanstack-start-fullstack` | 3,592 | 111.1 KB |
| `5-nextjs-fullstack` | 3,589 | 187.9 KB |
| `6-ai-chat` | 8,756 | 113.7 KB |
| `7-ai-agents` | 18,462 | 120.9 KB |
| `8-agent-service` | 7,304 | |

## 2026-12-25, a reviewer that knows the project

`8-agent-service` **1.2.0**

**In the factory, whoever reads a change now has the whole project beside it.** Before, the reviewer got only the lines that changed. It couldn't know a rule that stands in `AGENTS.md`, or that the same mistake sits in a second file.

- **A sandbox of its own for each review.** It can read, search and run small programs there. Nothing is taken out, and afterwards it is deleted.
- **If you changed `agents/reviewer/agent.md`,** add `tools: [run_command, open_file]` and `steps: 40`.

| Claude Sonnet 5.6, a project of 279 lines | 1.1.5 | 1.2.0 |
| --- | --- | --- |
| Planted mistakes found | 6 of 10 | 10 of 10 |
| Correct changes refused | 0 of 10 | 0 of 10 |
| One review | 1.6 cents | 3.5 cents |

[How we measured it](../docs/agent-architecture.md).

## 2026-12-25, more builds than sandboxes

`7-ai-agents` **1.2.1** and `8-agent-service` **1.1.5**

**Take this one if your agents run code on your own server.** Ten sandboxes may be open at once. The runner counted those of agents that were only waiting for a model, and refused everybody else. Of twelve builds that started together, none was finished, although the README promises fifty.

- **An idle sandbox makes room.** The one that rested longest stops, and its files stay. One with a running command is never taken away.
- **Whoever finds all of them busy waits,** half a minute in a conversation, and in the factory for as long as it takes.

| Builds at once, ten sandboxes, a script as the model | Before | Now |
| --- | --- | --- |
| 12 | 0 finished | 12 in 10 s |
| 50 | | 50 in 58 s |

We found it while we compared the factory with a single agent, on ten tasks with Claude Sonnet 5.6. Both were right ten times out of ten, and the factory cost a fifth more: [the numbers](../docs/agent-architecture.md).

## 2026-12-24, what people see while they wait

`4-react-spa` **1.6.0**, `5-tanstack-start-fullstack` **1.8.0**, `5-nextjs-fullstack` **1.3.0**, `6-ai-chat` **1.2.0**, `7-ai-agents` **1.2.0**, and a smaller step for `0-single-html` **1.4.2**, `1-vite-vanilla` **1.4.2**, `3-astro-react-islands` **1.4.2** and `8-agent-service` **1.1.4**

Every screen that can wait, photographed on a slow connection, on a phone and a desktop, in light and dark. On a fast one none of this showed:

- **A click showed nothing.** For as long as the server took, the menu named the new page above the old one. Now a line runs at the top of the window, and after half a second the old page steps back. A fast answer shows neither. The same line stands for signing in and out, booking, saving and deleting.
- **The React app began with an empty window** (4). Now `index.html` has the logo and the line, until the first page is ready. Its grey boxes are gone: in dark mode nobody could see them, and they took the menu away.
- **Three pages said something false while they loaded.** "You haven't added any files yet" next to a file that was being read (6, 7), and "No task yet" on the watch page (8).
- **A second click gave an agent the same task twice** (8), and a delete that failed said nothing (6, 7).
- **Changing the page on a phone scrolled past the menu** (4), because the focus moves to the content.
- **Shape:** the menu takes two rows on a phone and not three (5, 6), forms are as wide as a line of text and not as the window, the name of a machine stands above its photo, and buttons in empty boxes stand in the middle.

One of the new tests passed although the line could not be seen: another animation in 7 had the same name, and Playwright calls an element visible that is see-through. The tests ask for the opacity now.

| Template | Lines you own | JavaScript of the heaviest page |
| --- | --- | --- |
| `4-react-spa` | 2,570 | 99.7 KB |
| `5-tanstack-start-fullstack` | 3,498 | 110.8 KB |
| `5-nextjs-fullstack` | 3,495 | 187.9 KB |
| `6-ai-chat` | 8,731 | 113.6 KB |
| `7-ai-agents` | 18,431 | 121.0 KB |

The CSS of all of them stays below 5.2 KB, and no package was added.

## 2026-12-24, OpenAI and OpenRouter with real keys

`6-ai-chat` **1.1.3**, `7-ai-agents` **1.1.3**, `8-agent-service` **1.1.3**

GPT-6.2 Sol and GLM 5.4 did what Sonnet did before: notes with a yes and a no, two researchers at once, words in the middle of an answer, memory, and a page with planted orders that neither followed. GLM showed two faults:

- **A limit holds with OpenRouter too.** Eighteen hosts offer GLM there, one of them for half as much again. A task with 3 cents spent 4.2. Now a host that costs more than our price doesn't get the question.
- **GLM thinks less.** Left alone it thinks as much as it can, and a short answer was all thinking and no text. On "high" it solved the same calculation three times out of three, for 0.19 cents instead of 0.43 and in 6 seconds instead of 14. On "low" one of three was wrong.

## 2026-12-24, the first day with a real model

`6-ai-chat` **1.1.2**, `7-ai-agents` **1.1.2**, `8-agent-service` **1.1.2**, and a smaller step for `0-single-html` **1.4.1**, `1-vite-vanilla` **1.4.1**, `3-astro-react-islands` **1.4.1**, `4-react-spa` **1.5.1**, `5-tanstack-start-fullstack` **1.7.1** and `5-nextjs-fullstack` **1.2.1**

Until today a script played the model. Claude Sonnet 5.6 found four things that the script never could, and a look around them a fifth:

- **Money that is only put aside is not gone.** Each call puts aside what its longest answer would cost, about 16 cents. A few at once used up a budget that way, and the others ended with "limit" without having spent anything. Now they wait until some of it comes back.
- **A small budget can be spent.** An agent with 25 cents stopped after 9, and one with 15 never began. Now its last answers get a lower limit for their length.
- **Half an answer says that it is one.** An answer that reached its longest length looked finished. Now it ends with "limit" or "interrupted".
- **Tests see nothing of `.env`** (all nine). Bun reads that file for tests as well, so with a key in it `bun run unit` asked the real model, for real money. `scripts/no-env.ts` empties its names for tests and for everything they start.

- **Words that nobody read come back** (7). When an answer ended early, because of a limit or a model that was down, what the person had added in between was gone. It is in the box again.

| With Sonnet | Before | Now |
| --- | --- | --- |
| Three questions at once on 20 cents | 1 done, 2 "limit" | |
| Eight questions at once on 20 cents | | 8 done, 7 s, 1.2 cents |
| Thirty-three calls in seven tasks, with the cache of the provider | 88 cents without it | 41 cents |

What it did right the first time: it asked before it wrote a note, kept the no apart from the yes, gave work to two researchers, took in words in the middle of an answer, ignored a page that told it to ask for card numbers and warned the visitor, and went from one sentence to a checked and reviewed branch in 16 seconds for 3.4 cents, in Docker sandboxes.

## 2026-12-24, a page can no longer stop the server

`6-ai-chat` **1.1.1**, `7-ai-agents` **1.1.1**, `8-agent-service` **1.1.1**

**Take this one if you use any of the three.** Somebody who gave the chat a link, or a page that an agent opened, could keep the server busy for minutes, and nobody else got an answer. Why, and what replaced it: D27.

| Page | Before | Now | The server stands still for |
| --- | --- | --- | --- |
| 50 KB, boxes in boxes | more than 10 s | 5 ms | 5 ms at most |
| 2 MB, ordinary paragraphs | more than 20 s | 0.3 s | 73 ms at most |
| 2 MB, eleven other kinds made to hurt | up to more than 20 s | 0.3 s at most | 78 ms at most |
| Twelve real pages, 32 KB to 1.8 MB | 39 to 1,333 ms | 8 to 95 ms | the same or less |

Three more, found because one browser test failed once in ten minutes of tests. Each has a test with a slow connection now:

- Words that somebody added right after their question overtook it. They came back into the box without a message (7).
- Stop, pressed before the question had arrived, stopped nothing (6, 7 and the chat window of 8).
- Added words that came back after a stop were sent as a new question as well (7).

The build of 8 checks the weight of its start again. It had looked at the wrong file and said 108 KB, the truth is 1.3 MB, of which 105 KB are ours. It still starts in 60 ms.

Old pages in another character set than UTF-8 are read right now. 22 packages fewer in each template: 353, 401 and 181, and with them a version of `domutils` with a known hole.

## 2026-12-24, an agent on a website that already exists

`8-agent-service` **1.1.0**, `5-tanstack-start-fullstack` **1.7.0**, `5-nextjs-fullstack` **1.2.0**, `6-ai-chat` **1.1.0**, `7-ai-agents` **1.1.0**

One small file stands between the browser and the agent service. A static site gets a chat with one setting and a button, an app with its own login gets it with a recipe. Why this way and not by merging the chat template into the project: D26 and [AI in a project that already exists](../docs/ai-in-existing-projects.md).

| What it does | Proof |
| --- | --- |
| A visitor asks from a page with a strict security policy, and the agent answers from the pages of that site | test in a real browser with the built service |
| The browser chooses neither the agent nor the money, and other sites get nothing | unit tests of the door |
| The agent reads no other site, also when a page forwards | unit test |
| The next person at the same computer sees nothing of the conversation before | test in a real browser |
| Visitors who said nothing for a month are deleted with everything they asked | unit test |
| The recipe `agents` works in TanStack Start and Next.js: the person who is signed in gets an answer, somebody else 404, nobody 401 | two fresh projects, built, in Chrome on a desktop and a phone |
| A project made with `--english` has no Hungarian in it, also when the template has no example to leave out | test for every template |

### Numbers

| Template | Lines you own | Words for agents | Packages |
| --- | --- | --- | --- |
| `8-agent-service` | 6,880 | 1,394 | 203 |
| `6-ai-chat` | 8,317 | 3,476 | 375 |
| `7-ai-agents` | 18,002 | 6,563 | 423 |

The door and the window added 782 lines and no package. The window is 5.4 KB compressed, and the build fails above 10 KB. The full-stack templates only got the recipe.

**Not tested yet:** a real model that visitors try to lead away from the site, and an answer that streams through a rewrite between two Vercel projects.

## 2026-12-24, agents without a web app

`8-agent-service` **1.0.0** (new)

A small server that takes tasks over HTTP, works on them and says how it goes. A website, a terminal, a desktop app or another agent is the client. Why it is a template of its own: D25 and [the agent as a service](../docs/agent-architecture.md). It runs without a key and without Docker: a script plays the model, everything around it is real. [The demo](https://website-architecture-2027.vercel.app/agent-service) replays a recorded run and sits on the index, because the service has no pages.

| What it does | Proof |
| --- | --- |
| A server dies in the middle of its tasks, another one finishes them, and no step is finished twice | `kill -9` on one of two built servers with twelve tasks: 48 of 48 steps after 40 seconds, 30 of them waiting |
| A new version arrives without breaking anything off | the same twelve tasks: 10.7 seconds, 0 steps broken off, 9.8 without the change |
| The same request twice starts one task | test on Postgres, the id comes from the client |
| Everybody sees only their own tasks, and an agent can't say yes to itself | unit tests on every address |
| A group of agents has one budget, however many run at once | race test on Postgres 17 |
| Private data and the words of strangers in one conversation: nothing leaves without a yes | unit test |
| Code from a model runs in a box without secrets, and the network is closed until the model asks | test with a sandbox in Docker |
| Three programs that use many agents: research, swarm, factory. Started again after a crash they do nothing twice | test with the built server |
| One image in two roles, so Vercel can answer in a function and work in a daemon | tried as two containers here, 30 tasks in 3 seconds |

### Numbers

| Template | Lines you own | Words for agents | Packages | Ready after | Memory, idle |
| --- | --- | --- | --- | --- | --- |
| `8-agent-service` | 6,098 | 1,241 | 203 | 83 ms | 53 MB |
| `7-ai-agents`, for comparison | 17,999 | 6,563 | 423 | 150 ms | 117 MB |

Median of five starts, Apple M3 Pro, Postgres 17 beside it (`bench/agent-swarm`).

**Not tested yet:** any of the three programs with a real model, or against one agent with the same money. More than a hundred tasks in one process, gVisor, Vercel Sandbox, and the service on Vercel itself, where containers and daemons are in beta.

## 2026-12-24, a chat and an assistant

`6-ai-chat` **1.0.0** (new), `7-ai-agents` **1.0.0** (new)

Two steps on top of `5-tanstack-start-fullstack`, for products with a language model in them. The choice of two, the engine and what we left out: D22, D23 and [the AI templates](../docs/ai-architecture.md). Both work without a key: a script plays the model, everything around it is real.

| Template | What it does | Proof |
| --- | --- | --- |
| both | An answer goes on after a reload, a lost connection or on another device | browser test |
| both | Limits for five hours, a week and the whole site hold with 50 questions at once | test on Postgres 17 |
| both | Every request begins with exactly the bytes of the one before, so the provider charges less for it | unit test |
| both | Files and pages with sources. An invented source number stays plain text | unit and browser tests |
| both | What a model writes never becomes HTML | unit and browser tests |
| 7 | A killed server is replaced, and the answer is finished | `kill -9` on the built server: done after 32 seconds, 30 of them waiting |
| 7 | A yes counts for one exact call, once | unit and browser tests |
| 7 | A page with hidden instructions gets nothing out without a question | test with a model that obeys the page |
| 7 | Helpers, schedules, memory, skills, artifacts, MCP in both directions, A2A, AG-UI | unit and browser tests, with stand-ins for the other side |
| 7 | From a sentence to a pull request, decided by your own check | tests with a stand-in for GitHub and a sandbox in Docker |

### Numbers

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `6-ai-chat` | 8,258 | 3,476 | 375 | html 6.8 KB, css 3.9 KB, js 113.5 KB, later 23.8 KB |
| `7-ai-agents` | 17,871 | 6,563 | 423 | html 7.0 KB, css 4.9 KB, js 120.8 KB, later 29.0 KB |

The chat window weighs 18.8 KB without React, the same one made with `useChat` and `react-markdown` 66.7 KB. A saved step of the agent costs 17 ms and 63 short queries with Postgres next door.

**Not tested yet:** real models and what they make of the instructions, real speech and embedding services, Claude or ChatGPT as an MCP client, an A2A agent of another company, a ready-made AG-UI client such as CopilotKit, Langfuse or Grafana, gVisor, Vercel Sandbox, a real GitHub App, Safari and Firefox for the chat, and long runs on Vercel.

## 2026-12-24, templates that real products can start from

`5-tanstack-start-fullstack` **1.6.0**, `5-nextjs-fullstack` **1.1.0**, `4-react-spa` **1.5.0**, `0-single-html`, `1-vite-vanilla`, `3-astro-react-islands` **1.4.0**

We imagined the products people build now, started them on the templates, and changed what got in the way (D21). Each defect was seen before it was fixed, unless it says otherwise.

| Template | What was wrong or missing | Now | Proof |
| --- | --- | --- | --- |
| both 5 | No way back from a lost password, and nobody confirmed an address | confirmed addresses, lost and changed passwords, deleting the account. They start with a mail key | unit and browser tests |
| both 5 | No sign-in with Google | two settings switch it on. It never opens an account whose address nobody confirmed | unit tests with Google's answer made up, and the whole way on both real servers. Not yet against Google itself |
| both 5 | Teams, staff, notices, payments, jobs, long lists, credits, an API, uploads, AI answers: every project on its own | ten recipes, 32 files of code | put into a blank project of both templates and tested with every push |
| both 5 | A list paged by date showed 14 of 130 rows | dates have milliseconds, like JavaScript | test with microseconds |
| both 5 | Another site could call an address in `api/` with a visitor's login | refused before your code runs | browser test |
| 5, TanStack | Safari before 16.4 was refused behind a proxy | it works | browser test |
| 3, both 5 | A form sent before its scripts arrived was lost | the button waits for them | browser test |
| 0 | A field drawn from the state lost its cursor with every letter | it keeps it | browser test |
| all but 2 | `--blank` left pieces of the example behind | it is empty, and passes its own checks | tested with every push |
| 1, 3, 4, both 5 | A project in one language had to take the other one out by hand, and following the guide broke `/` in 5 | `bun run new … --english`, and one list of languages in each template | tested with every push |
| 1, 3, 4, both 5 | The weight limit did not see screens that load later | it does | `bun run budget` |
| all | A new project ran its tests on GitHub and used up minutes | the hook in `.githooks/pre-push` runs them on your computer, for the exact commit | tried with real pushes to throwaway repositories |

**From an earlier version:** delete `.github/workflows/ci.yml` and copy `.githooks/` and the `prepare` script. In the full-stack templates run `bun run db:migrate`, the dates of older rows lose their microseconds.

### Numbers

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `0-single-html` | 1,023 | 660 | 17 | everything 16.9 KB |
| `1-vite-vanilla` | 1,473 | 839 | 65 | HTML 4.8, CSS 3.9, JS 1.1, later 1.4 KB |
| `3-astro-react-islands` | 1,805 | 1,143 | 393 | HTML 8.0, CSS 3.4, JS 60.0 KB |
| `4-react-spa` | 2,533 | 1,451 | 138 | HTML 0.2, CSS 3.4, JS 99.6, later 11.5 KB |
| `5-tanstack-start-fullstack` | 3,424 | 2,146 | 277 | HTML 6.6, CSS 3.4, JS 110.5, later 4.5 KB |
| `5-nextjs-fullstack` | 3,441 | 2,486 | 226 | HTML 10.6, CSS 3.5, JS 187.7 KB |

**Not tested yet:** Google itself, a real mail delivery, uploads against a real store, a real domain, and `harden.sh` on a real server.

## 2026-12-23, a Next.js template, and the servers and logins attacked

`5-nextjs-fullstack` **1.0.0** (new), `5-tanstack-start-fullstack` **1.5.0**, `4-react-spa` **1.4.2**, `0-single-html`, `1-vite-vanilla`, `3-astro-react-islands` **1.3.3**

The new template is the TanStack one on Next.js: same app, database, words and tests (D19). Then we ran both on a real server setup and tried to break them, and Astra 6.3 read the code (D20). Each row was seen going wrong before it was fixed, unless it says otherwise.

| Template | What was wrong | Now | Proof |
| --- | --- | --- | --- |
| both 5 | A login link with a tab in it, `/<tab>/evil.example`, was taken for an address on this site | spaces of any kind are refused | unit and browser tests |
| both 5 | When the database failed, working login tokens and mail addresses went into the log | the values of a query never reach it | 4 tokens before, 0 after, on Postgres 17 |
| both 5 | "Signed out" also when the session was still alive on the server (read by Astra) | it says so, and you can try again | unit test, and with the table taken away |
| both 5 | Other tabs kept showing the account after a sign-out | they load again | browser test |
| both 5 | One person could book every machine for a year (read by Astra) | ten bookings at a time, also with many clicks at once | test on the in-memory Postgres |
| both 5 | Every made-up address under `/api/auth/` left a row in the database (read by Astra) | only the three calls the site uses are answered | unit and browser tests |
| both 5, server | Four logins of 30 MB tripled the memory of the app | Caddy stops at 200 KB with 413, and the app has a memory limit | measured |
| both 5, server | The app was an administrator of Postgres | a role that owns one database | `rolsuper` is false |
| both 5, server | `deploy/compose.yml` read two folders that do not exist on a server you deploy to over SSH (read in the docs) | nothing is read from the server's disk | `docker inspect` |
| 4 | Other tabs kept the last person's loans after a sign-out | they load again | browser test |
| 4 | The container could not be built at all | it can | `bun run images` |
| 1, 3, 4, server | The build copied your `node_modules` and `.env` files into its first stage | `.dockerignore` | `bun run images` |
| 1, 3, 4, server | Caddy let browsers keep the answer to a missing script for a year. In 4 that was the start page | 404, not kept | measured |

`bun run images` builds the container of every template, because the gate has no Docker.

**If you run 1.4.0 on your own server:** the old database keeps working with the new files, but its role stays an administrator. To change that, make a dump, start on an empty volume and put the dump back. Backups are in the volume `backups` now, no longer in `deploy/backups`.

### Numbers

| Template | Lines you own | Words for agents | Packages | Heaviest page, compressed |
| --- | --- | --- | --- | --- |
| `4-react-spa` | 2,404 | 1,166 | 138 | HTML 0.2, CSS 3.4, JS 98.8 KB |
| `5-tanstack-start-fullstack` | 2,588 | 1,531 | 277 | HTML 6.6, CSS 3.4, JS 108.8 KB |
| `5-nextjs-fullstack` | 2,661 | 1,874 | 226 | HTML 10.2, CSS 3.5, JS 186.9 KB |

**Not tested yet:** a real domain, and `harden.sh` on a real server.

## 2026-12-23, inner pages of the React app on Vercel

`4-react-spa` **1.4.1**

| What changed | Why | Proof |
| --- | --- | --- |
| On Vercel, unknown addresses lead to `/` instead of `/index.html` | opening or reloading `/login` or `/loans` on the live demo answered 404: `cleanUrls` takes the name `index.html` away | `bun run smoke` in `site/` opens `/login` on the live demo |

Nothing else changed, so the numbers of 1.4.0 hold. If you deployed this template to Vercel before, take over the last line of `vercel.json`.

## 2026-12-23, the app templates reviewed as foundations

`4-react-spa`, `5-tanstack-start-fullstack` **1.4.0**, `0-single-html`, `1-vite-vanilla`, `3-astro-react-islands` **1.3.2**

We tried to break the three app stacks, and Astra 6.3 read the code. Each row was seen going wrong before it was fixed, unless it says otherwise. The Next.js project in `bench/` got the same fixes where they apply.

| Template | What was wrong | Now | Proof |
| --- | --- | --- | --- |
| 5 | Sent before the scripts had loaded, the login form put the password into the address | `method="post"` | browser test without JavaScript |
| 5 | Pages with a person's name had no caching header | `private, no-store`, unless a route says otherwise | browser test |
| 5 | A loan that had started vanished from "My reservations" | it stays until its last day is over | unit test |
| 5 | Every deployment put deleted sample machines back | `db:seed` is a command of its own | run on Postgres 17 |
| 5 | Two of three deployments at the same moment failed | they wait for each other | four at once on Postgres 17 |
| 5 | A personal page looked up the session three times, 7 queries in all | once, 3 queries | query log |
| 5 | The browser tests would have used a real `DATABASE_URL` from the shell (read in the code) | always the database in memory | |
| 5 | The database changed before the build had passed (read in the code) | after it | |
| 4, 5 | A sign-out that failed said nothing | it says so, and you stay where you are | browser tests |
| 4 | When the session ended during work, the app only said "try again" | it leads to the login, and back afterwards | browser test |
| 4 | The next person to sign in could see the last one's loans | their data goes first | browser test |
| 4 | A refusal was lost with its row, and a second one replaced the first | kept above the list, one for each loan | browser test |
| 4 | A new loan brought back rows that were on their way | the last answer asks for the list | browser test |
| 0, 1, 3, 4 | On your own server, Caddy marked API answers without a header as public (read in the code) | `no-store` | Caddy's docs, not run |

`AGENTS.md` of both app templates has a new table, "Change a part": where each part lives, and what stays when you replace it. Why: [D18](decisions.md). What a Next.js template would look like: D19.

**Updating a project:** a new database no longer fills itself. Run `bun run db:seed` once if you want the samples.

| Template | Lines you own | Words for agents | Packages | Heaviest first load |
| --- | --- | --- | --- | --- |
| `4-react-spa` | 2,392 | 1,145 | 138 | HTML 0.2, CSS 3.4, JS 98.7 KB |
| `5-tanstack-start-fullstack` | 2,514 | 1,342 | 277 | HTML 6.2, CSS 3.4, JS 108.7 KB |

## 2026-12-23, code colours you can see

`0-single-html`, `1-vite-vanilla`, `3-astro-react-islands`, `4-react-spa`, `5-tanstack-start-fullstack` **1.3.1**

| What changed | Why | Proof |
| --- | --- | --- |
| Quoted code follows GitHub's theme: red keywords, blue strings, purple calls, green tags, orange values, grey comments | the owner could barely see the mixed colours of 1.3.0 | `bun run tokens` fails when one falls under 4.5:1 on the code block |
| The colours are `code-*` tokens in `DESIGN.md`, plain values without `color-mix()` | browsers from before 2023 showed bold and grey only | |
| Calls, numbers, constants, attributes, operators and text in backticks get a colour too | most of a block was plain | unit tests in `highlight.test.ts` |

On the pale block of the dark theme GitHub's own colours are deep, so ours are brighter there. The highlighter is 74 lines, 1.0 KB compressed. The whole page of `0-single-html` is 16.3 KB.

## 2026-12-23, code in colour

`0-single-html`, `1-vite-vanilla`, `3-astro-react-islands`, `4-react-spa`, `5-tanstack-start-fullstack` **1.3.0**

| What changed | Why | Proof |
| --- | --- | --- |
| The code a page quotes has colours for keywords, strings and comments | plain code is slow to scan | unit tests, and contrast measured in Chrome on every block, light and dark: 5.2 or more |
| Our own 36 lines (`shared/highlight.ts`), 0.6 KB compressed, instead of a font or a package | [Geist Mono Highlight](https://geist-mono-highlight.vercel.app) needs no script, but its font file is 837 KB and it guesses | measured 23 December 2026 |
| Browsers without `color-mix()` (before 2023) show bold keywords and pale comments | the code has to stay readable everywhere | the same check with `color-mix()` switched off |

It knows our short excerpts, not every language: text in backticks and regular expressions stay plain. The whole page of `0-single-html` grew from 15.8 to 16.1 KB. In `1-vite-vanilla` and `3-astro-react-islands` the colours are made during the build, so the browser gets no extra script.

## 2026-12-23, the first visit after a quiet spell

`5-tanstack-start-fullstack` **1.2.1**

| What changed | Why | Proof |
| --- | --- | --- |
| After 30 quiet seconds, by the clock, the server takes new database connections, and the login follows | the live demo answered 500 to the first two visits after a pause: the host had put the server to sleep, the database had closed its connections, and the driver's own timers slept too | a unit test moves the clock; on the live demo, requests sent at once after six quiet minutes |

The full-stack Next.js project in `bench/` got the same change with 1.4.0.

## 2026-12-23, every template shows what it is

All six templates **1.2.0**

| What changed | Why | Proof |
| --- | --- | --- |
| Every template opens with a page that explains its stack and has something to try: an invitation editor, a booklet planner, a loan planner with React islands, a lending desk, a booking app | the owner wants to check, demo and present each one | [docs/demos.md](../docs/demos.md) |
| Every demo and the index in English and Hungarian. The Hungarian is written on its own, and the English was rewritten to sound like a person | the owner found the pages robotic | [docs/voice.md](../docs/voice.md); tests check that both languages have the same keys and that the switch keeps your place |
| The header stays at two rows or fewer on a phone | the language switch pushed one demo to three | shared styles, checked at 360 px in both languages |
| Six public demos, and an index that helps to choose | the only demo online was the Astro one | `bun run smoke` in `site/` follows every short address |
| `bun run new <template> <folder> --blank` starts without the demo, now for all six | a new project should not begin by deleting ours | every push checks and builds a blank copy of each template it touches |
| `2-astro-vanilla`: tests take their samples from the content, not from the demo's ids | with other content the suite broke | a blank copy passes 136 browser tests |
| `2-astro-vanilla`: an unknown picture in a gallery section fails the check | the sample page crashed where the check had passed | broken-input case `broken-gallery-media` |
| `2-astro-vanilla`: the stone scene reports a stop only once it stands still | it rounded its position, so for about 50 ms it was still drawing | the scene's tests pass 12 times in a row |
| The comparisons behind the choices are in `bench/`: data link, Next.js twice, React in Vite, one HTML file | figures on the pages must come from a saved run | `scripts/check.ts` compares them |

### Numbers

Measured as below. The pages grew because they now carry the explanation, in two languages; `--blank` leaves it out.

| Template | Lines you own | Words for agents | Packages | Heaviest first load |
| --- | --- | --- | --- | --- |
| `0-single-html` | 964 | 586 | 17 | whole page 15.8 KB |
| `1-vite-vanilla` | 1,427 | 648 | 65 | HTML 4.6, CSS 3.7, JS 2.9 KB |
| `2-astro-vanilla` | 7,639 | 2,392 | 562 | CSS 12.6, JS 8.5 KB |
| `3-astro-react-islands` | 1,638 | 777 | 393 | HTML 7.8, CSS 3.3, JS 60.0 KB |
| `4-react-spa` | 2,243 | 906 | 138 | HTML 0.2, CSS 3.3, JS 98.5 KB |
| `5-tanstack-start-fullstack` | 2,387 | 918 | 277 | HTML 5.8, CSS 3.3, JS 107.9 KB |

`bun run measure` counts only the scripts named in the page, 1.1 KB for `1-vite-vanilla`. The 2.9 KB is from a browser (`site/demos.json`), with the scripts that load later.

**Not tested yet:** the new pages in Safari and Firefox (only `2-astro-vanilla` runs there on every push), sign-up on the live full-stack demo, response times against Next.js on a quiet machine.

## 2026-12-22, new names

All six templates **1.1.0**

| Tag before | Tag from 1.1.0 | Title |
| --- | --- | --- |
| `0-html` | `0-single-html` | Single HTML file |
| `1-vite` | `1-vite-vanilla` | Vite + vanilla TypeScript |
| `2-astro` | `2-astro-vanilla` | Astro + vanilla JS |
| `3-islands` | `3-astro-react-islands` | Astro + React islands |
| `4-app` | `4-react-spa` | React app |
| `5-fullstack` | `5-tanstack-start-fullstack` | Full-stack React (TanStack Start) |

The owner could not tell from `4-app` what was inside (D11). Only names changed, so the numbers below still hold. Earlier releases keep their old tags; the tables below use the new folder names.

## 2026-12-22, second round

`0-html`, `1-vite`, `3-islands`, `4-app`, `5-fullstack` **1.0.1** and `2-astro` **1.0.0**

| What changed | Why | Before | After |
| --- | --- | --- | --- |
| Zod no longer generates code (D9) | full test run in Firefox | 12 failed tests | 0 of 160 |
| Page tests fail on anything the security policy blocks | Chromium kept the same problem quiet | not seen | seen on every push |
| The weight check counts Astro islands and imported scripts | `bun run measure` showed 0.1 KB | 0.1 KB | 59.4 KB of 75 |
| Independent steps of `2-astro-vanilla` run together, fewer Lighthouse runs (D10) | S1, S2, own timing in [fast-checks](topics/fast-checks.md) | 473 s | 212 to 220 s, 300 s once (cause not established) |
| The backup waits for the tables | a restore test | empty backup | 9 of 9 rows restored |
| `2-astro-vanilla` has its own `brand`, `ship`, `climb` and `astro` skills, `3-astro-react-islands` has `astro` | every folder must work alone | 0 | 4 |

New research: S1 to S19, four topic pages and ten decisions, first version of this wiki.

### Numbers

Compressed with Brotli. Pipeline time is the full `ci` alone on an 11-core Mac, browser tests included.

| Template | Lines you own | Words for agents | Packages | Heaviest first load | Pipeline |
| --- | --- | --- | --- | --- | --- |
| `0-single-html` | 510 | 357 | 17 | whole page 6.4 KB | 1.2 s |
| `1-vite-vanilla` | 524 | 418 | 65 | HTML 1.6, CSS 2.6, JS 1.0 KB | 5.6 s |
| `2-astro-vanilla` | 7,246 | 2,173 | 562 | CSS 11.7, JS 8.3 KB | 212 s |
| `3-astro-react-islands` | 651 | 487 | 393 | HTML 4.4, CSS 2.5, JS 59.4 KB | 8.4 s |
| `4-react-spa` | 871 | 543 | 138 | HTML 0.2, CSS 2.4, JS 108.9 KB | 9.9 s |
| `5-tanstack-start-fullstack` | 1,164 | 651 | 277 | HTML 2.0, CSS 2.5, JS 118.0 KB | 17.2 s |

"Lines you own" leaves out tests, tooling and generated files. `2-astro-vanilla` is larger because it carries a finished demo site with WebGL scenes in two languages.

**Not tested yet:** the server setup behind a real domain with HTTPS, `harden.sh` on a real server, and the Cloudflare and Vercel builds of the new templates beyond building them.

## 2026-12-22, first round

`0-html`, `1-vite`, `3-islands`, `4-app`, `5-fullstack` **1.0.0**

The repository became a collection of six templates. New: one design system for all (S11, S12), Bun tooling (S1, S3, D2), three kinds of hosting (S8, S9), protection against harmful packages (S10, D7), and the full-stack stack (S5, S6, S7, D4).

## Before 2026-12-22

`2-astro-vanilla` grew as this repository's only starter. That state is tagged `paperweight-astro-2026.12.22`, and the [spec](../docs/architecture-final.md) records its history.
