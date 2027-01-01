# AGENTS.md

A chat with a language model, on accounts and a database of your own. The server renders each page, then React takes over in the browser.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `src/routes/` | One file per address (TanStack Start). `routes/api/` answers with data instead of a page |
| `src/routes/_signed-in/` | The pages that need an account. `route.tsx` guards them all, the folder is not part of the address |
| `src/features/<name>/` | One feature: `tables.server.ts` (its tables), `store.server.ts` (its queries, with the columns a visitor may see), `functions.ts` (what the browser may call), logic with tests, components |
| `src/features/chat/` | The conversations. `answer.server.ts` makes an answer, `store.server.ts` has the queries, `useAnswer.ts` listens in the browser. See The chat |
| `src/features/files/` | The files people add. `read.ts` reads them in the browser, `store.server.ts` searches. See Files |
| `src/features/voice/` | Dictating a question and reading answers aloud. `useVoice.ts` records in the browser, `hear.server.ts` gets the words |
| `src/features/feedback/` | Was the answer right? `cases.server.ts` turns corrected answers into tests. See Feedback |
| `src/features/usage/` | The ledger, and the limits. `limits.ts` has the numbers. **Selling a larger limit?** `bun run add selling` brings a plan for it, `bun run add access` the plan without the payment. Both let credits pay when a limit is full. A limit has three numbers: what is sure, what is estimated because a call broke off, and what is left. `money.ts` is the one way to show them. `trace.server.ts` sends answers to a service for traces |
| `src/server/outside.server.ts` | The only way to an address that a person or a model gave us |
| `src/server/page.server.ts` | Reads a page of the internet as text. `html.ts` goes over it once, in pieces, so no page can hold up the server. Keep it that way: no tree, no library that builds one |
| `src/server/models.server.ts` | The models people can choose, with their prices |
| `src/lib/brand.ts` | The name of the product |
| `src/words/` | Every sentence a visitor reads, one file per language. `home.*.ts` is the front page. See Languages |
| `src/server/` | Database, schema, login and settings. Never reaches the browser |
| `src/start.ts` | Runs around every request: security and caching headers, the cross-site check, logging and hiding internal errors |
| `src/lib/` | Shared pieces: `Form`, `useChange`, `Sure`, `useTime` (a date in the hours of whoever reads it), `Copy`, `policyFor` (what a page may load, and from where), `Progress`, `Field`, `seo`, `Expected`, the error and missing pages. Import `z` from `zod.ts` here, never from the package: it is Zod Mini, 14 KB smaller, set up for the security policy |
| `drizzle/` | Database migrations, made by `bun run db:generate` |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `tests/e2e/` | Browser tests against the built server. `pages.spec.ts` checks every page in `config.pages`. What no page can make, such as somebody from the staff, a file in `seeds/` puts into the database before the server starts: see `scripts/fill.ts` |
| `DESIGN.md` | Every design value. See the `brand` skill |


## Add a feature

1. `features/<name>/tables.server.ts`, and a line for it in `server/schema.ts`. `bun run db:generate` writes the migration. Read it.
2. `store.server.ts` with its queries, each one with the `Db` as its first argument, and a test beside it on `openPglite("memory")`.
3. `functions.ts`: one server function per thing the browser may do, with `.validator()` and `[signedIn]`.
4. A route. Private pages go into `routes/_signed-in/`. A public one goes into `sitemap[.]xml.ts` and `config.pages`, where every check finds it.
5. Its words in every language, and a browser test for the one path that must never break.

**Look here before you write your own.** `bun run add` lists what is tested and ready: a contact form, booking a time, jobs that are tried for days, limits, mail over SMTP, teams, a staff area, a new email address for an account, notices, webhooks, long lists, selling a course or a plan with Stripe, credits, errors that somebody hears of, an API with keys, uploads, AI answers. `bun run add <name>` puts one in with everything it needs, and `--dry-run` shows it first. The `blocks` skill has the reasons. `ai` and `uploads` don't fit in here, because the chat has its own.

## The chat

A question becomes a **run**: up to eight calls of the model, with tools in between. `answer()` makes it, and every step is written down before the next one starts.

1. **Only ever add to a conversation.** `entries` holds each message as the model got it or gave it. Never change, shorten or reorder one, and keep the column `json`: `jsonb` sorts the keys. A provider recognises the beginning of a request byte by byte. One changed byte makes the whole conversation cost full price again, and some models refuse it.
2. **What changes goes to the end.** The instructions of a conversation stay as they were when it began. Today's news belongs into a tool result or the next question. So does the date: each question says when it was asked (`added.ts`). Tools and model may change with a new question, never in the middle of an answer: `sent.server.ts` keeps what the model saw, and leaves out thinking from before a change, because some models refuse the request otherwise.
3. **Every call goes through `holdFor` and `bill`.** Without them it costs money that no limit sees. Call the model that `holdFor` gives back: with little money left, its answer has to be shorter. `pay()` in `usage/pay.server.ts` does both for a call that answers at once, such as a title or a summary.
4. **A tool takes the person from `asker`, never from its input.** The model can be talked into writing any id. Its errors go to the log, and the model only hears that it failed.
5. **Text that came from outside is never an instruction.** Files, pages and mails go in as tool results. A tool that changes something needs a person who agrees: that is `7-ai-agents`, not this template.
6. **The browser stops listening, the answer goes on.** Only `stop()` ends it. A server that dies leaves a run without a sign of life, and after 30 seconds it counts as interrupted.
7. **Long conversations go on from notes.** When a request fills two thirds of the `window` of its model, the model writes notes after the answer, and the next question starts from them. Our code adds the sentences whose numbers, names and addresses the notes left out. The conversation itself stays whole, and `look_back` finds its exact words. See `notes.server.ts`.

## Feedback

Below each answer people say whether it was right, what was wrong and what would have been right. It is saved with the conversation and deleted with it.

**Before anybody has corrected anything,** `bun run questions` asks a real model twenty questions about made-up files, and code checks the answers: the right number, the right source, a letter that gives orders, a question that no file answers. Run it after a change of the model, the instructions or the search. Put questions of your own into `features/feedback/questions.ts`, each with a good and a bad answer: the test reads those, so a check that lets everything through is found without a model.

1. **A corrected answer is a test case.** `bun run cases` prints them, `bun run cases --try` asks each one again with your instructions as they are now. The model then says which answer comes closer to what the person wrote. It is asked twice with the answers swapped, because models like the first one, and only the same verdict twice counts.
2. **Every fourth case is held back.** You see how many of those got better, not which. Keep a change only when they improve too. With fewer than about 100 cases chance decides as much as you do.
3. **Read cases yourself first.** Twenty read cases tell you more than a score. The model that judges can be wrong as well, so check its verdicts against your own.
4. **Cases are private conversations.** The page says so where people write the better answer. Keep the export where your database could be, and delete it afterwards.
5. **Nothing learns by itself.** You change `instructions.ts`, and new conversations use it.


## Files

The browser reads a file and sends only its text, so the server never opens a PDF or a Word file. A picture or a scanned page is drawn anew in the browser, small and without the place where it was taken, and goes through `/api/files/look` to a model that sees. The server cuts the text into passages, and three tools let the model list, search and read them.

1. **Every query on `passages` asks for `userId`.** It comes from the session, and `store.test.ts` tries it as somebody else.
2. **Words work at once, meanings come later.** `readMeanings` goes on wherever it stopped, also after a change of the model. Without a key for one, or without budget, words alone find a lot.
3. **A tool that finds something answers with `{ sources: [{ source, title, page, file, at, … }] }`.** The model quotes `[12]`, and the page makes a link of it only when a tool really gave that number.
4. **Another kind of file:** a reader in `read.ts` and its ending in `kinds.ts`. It gives the text by page, with `#` before headings.
5. **The original file is not kept, and neither is a picture.** The chat model reads the description of a picture, not the picture itself. A product that needs the original takes `uploads` from the `blocks` skill.
6. **A page by its address** goes through `readPage`, which opens it with `outside()`, never with `fetch`. That refuses your own network and the secrets of a cloud, checks every redirect, and connects to the address it checked.
7. **What is known besides the text** stands in the column `about`: what a picture shows with words to search for, or the author, date and address of a page. A browser can only send the first kind.
8. **The model that sees** is `reader()` in `server/models.server.ts`. With a server of your own it is `PICTURE_NAME`, so no picture leaves it.

## Voice

The browser records, `/api/voice` sends the recording to a service, and the words land in the question box. The person reads them before they send anything. We keep no recording.

1. **Another service:** a function that returns a `Listener` in `server/listen.server.ts`, with its price for an hour.
2. **A test never opens a real microphone.** `voice.spec.ts` gives the page a hum of its own.
3. **Tell your visitors** in your privacy page which services hear them, look at their pictures and read answers aloud.
4. **Reading aloud** needs no service: the voices of the device do it. `server/speak.server.ts` has the services that sound better, and `voice/pieces.ts` decides what is read. Code, steps and numbers of sources are not.

## Traces

The rows of `usage` say for each call of a model when it began, when its first word came, when it ended, what it read, wrote and cost, and whether it failed. With `OTEL_EXPORTER_OTLP_ENDPOINT` set, `usage/trace.server.ts` sends each answer to that service when it is over: Langfuse, Grafana, or any collector that takes OpenTelemetry as JSON.

1. **Only numbers and ids leave.** What people ask, what tools find and what the model says stays in the database. So does the name of a tool that isn't in `chat.tools`, because a model can make one up. `trace.test.ts` looks for a hidden word in everything that is sent.
2. **A new kind of call** outside of an answer gets a word in `Task` in `usage/tables.server.ts`.
3. **Nothing waits for the service.** When it is away, our log says so, and that trace is lost.

## More

**Add a tool:** `tool({ about, input, run })` from `tool.server.ts`, passed to `answer()` in `talk.server.ts`. Give it a name in `chat.tools` of both words files.

**Test it** with `scripted()` from `server/scripted.server.ts`: a model that says what the test tells it, and shows the test what it was asked. Never call a real provider in a test.

**The race test** needs a real Postgres, since the one inside the tests does one thing at a time: `RACE_URL=postgres://… bun test usage/race` on an empty database. Run it after every change in `features/usage/`.

## Rules

1. **Every server function is a public address.** Anyone can call it with anything. Give it `.validator(schema)`, and `.middleware([signedIn])` when it needs an account.
2. **A query for one person filters by that person's id**, in the query itself. A guard in `beforeLoad` only decides what to show. Pages are never cached; a page that is the same for everyone sets its own `Cache-Control`.
3. **Files that touch the database or a secret end in `.server.ts`.** The build stops when the browser would load one.
4. **Let the database keep the promise.** A rule that must hold when two people click at once is a key or a constraint, not an `if`. Where a count decides, like "ten at most", lock the row that they belong to with `for("no key update")`. The plain `for("update")` also holds up everybody who only points to that row, and two of them can end up waiting for each other. What two people can edit has a `version`: the page sends the one that it showed, the `where` asks for it, and whoever comes second gets `changed` and loses nothing of the first.
5. **`throw new Expected("code")` for problems a visitor can fix**, and add the sentence for that code to `problems` in every words file. Any other error is logged, and the visitor sees a general sentence. Zod messages are codes too.
6. **A route loads its data in `loader`.** After a change call `router.invalidate()`. Add TanStack Query when something has to refresh by itself.
7. **Write the test first and see it fail.** Logic gets a unit test, queries a test on the in-memory Postgres, behaviour a browser test.
8. A migration must work with the version that is still running: add first, remove one release later. Never edit one that was released. `db:migrate` never lets the site wait behind it for a busy table: it tries for a minute and a half, then stops with nothing changed.
9. A button that needs React stays off until React is there: `disabled={!useReady()}`. An early click is lost otherwise. While its answer is on the way, the button is off and the line at the top shows. `Form` does all of it for a form, with what is wrong under each field. `useChange()` does it for a button: `change` runs, `off` goes into `disabled`, `wrong` shows the line or the problem. `Sure` asks before something is gone for good. `<Progress />` is for everything else. A change of page shows it by itself. Every form also has `method="post"`, so its fields can never get into the address.
10. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
11. Never edit generated files: `routeTree.gen.ts`, `tokens.css`.

## Languages

English has no prefix, every other language is under its code, such as `/de/about`, with the same paths. The routes know only `/about`: the `rewrite` option in `router.tsx` takes the prefix off and puts it back, so write links as usual. A page has one language, and the switch in the header loads the other one.

- **Words:** `useWords()` in a component, `match.context.words` in `head`. `en.ts` sets the shape, so a key missing elsewhere fails `check`. A visitor downloads only their own language.
- **Errors:** the server and Better Auth send codes, `problem()` turns them into sentences. An unknown code gets the general one.
- **Add a language:** write `xx.ts`, `home.xx.ts` and `account.xx.ts`, add it to `words/locales.ts`, `words/index.ts` and `words/mails.ts`, draw `public/share.xx.png`, add it to `saved` in `routes/index.tsx`, and add its pages to `config.pages`.
- **Remove Hungarian:** delete the `hu.ts` files, `public/share.hu.png`, every line that ends with `hungarian` and what stands between `hungarian:start` and `hungarian:end`, its addresses in `config.pages`, and `tests/e2e/languages.spec.ts`. A new project made with `--english` starts without it. <!-- hungarian -->
- **Share picture:** `bun run share` writes `public/share.png`. For another language run it with that headline, rename the result to `share.xx.png` and run it again for English.

## Commands

| | |
| --- | --- |
| `bun run dev` | Local site with its own database in `.data/`. Nothing to install or start |
| `bun run check` | After every edit: types, lint, format, unit and database tests, generated files |
| `bun run ci` | Check, build, weight limits, browser tests. Runs by itself when you push `main` (`.githooks/pre-push`), and nowhere else: GitHub tests nothing |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run add <block>` | A tested feature with its tables, settings, pages and tests |
| `bun run blocks` | Which blocks are here, and which of their files you changed |
| `bun run blocks diff <block>` | What you changed in it, what the block in `.agents` has new, and where both did |
| `bun run blocks data` | What is kept about people and how long, read from the tables, and who outside gets something. The privacy notice has to say the same |
| `bun run blocks uses <block>` | Who calls it, and what would have to go with it. Look here before you change what it exports |
| `bun run states` | Every way in which a part can look, without an account: from the files `states.tsx`. Write one beside a component of yours, and a browser test reads it in every language, light and dark |
| `bun run db:generate` | After changing a table. Read the SQL it writes |
| `bun run cases` | The answers that people corrected. With `--try` it asks them again, which costs three calls each. Stop `bun dev` before, when both use the database on your machine |
| `bun run questions` | Twenty questions to the real model of your `.env`, checked by code, for some cents. `--only 4,10` asks some of them, `--model id` another model |
| `bun run db:migrate` | Updates the database in `DATABASE_URL`. Every deployment runs it |
| `bun run format`, `share`, `generate` | Formatting, the share image, the tokens |

## Hosts

- **Vercel:** set the settings from `.env.example`. A deployment builds first, then updates the database. Give previews a database of their own, or a branch changes the live one.
- **Your server:** `deploy/compose.yml` runs the app, Postgres, Caddy and a daily backup. See `deploy/VPS.md`.
- **Cloudflare:** `NITRO_PRESET=cloudflare_module bun run build`. Workers may not share a database connection between requests, so `getDb()` and `getAuth()` have to open one per request through Hyperdrive. That part is not in this template.
- **Two proxies in front** (a CDN, then your own): login tries are counted by visitor address. Name them in `TRUSTED_PROXIES`, or everybody shares one counter. On your own server that is a line in `deploy/Caddyfile`.
- **Connections:** each running server opens up to ten (`DATABASE_CONNECTIONS`). Many servers need the pooler address of the database.

## Change a part

Each part has one place. Change it there and keep the rest. Do not add a layer "to be able to swap later".

| Part | Where | What stays |
| --- | --- | --- |
| Postgres host (Neon, Supabase, RDS, your own) | `DATABASE_URL` | All code |
| Drizzle → Kysely, Prisma, SQL | `store.server.ts` files, `server/schema.ts`, `server/db.server.ts`, `drizzle/`, both `db:` scripts, the adapter in `auth-options.server.ts` | Server functions, routes, components, the tests' cases |
| Better Auth → Clerk, WorkOS, Supabase Auth | `server/auth*.server.ts`, `routes/api/auth/`, `features/account/` (`user.server.ts` answers who is asking). Move the accounts | `signedIn` and everything that uses it |
| Server functions → a public API, also for a phone app | Add a file in `routes/api/`. Check the user with `currentUser()`, the input with the same schema, and call the same `store.server.ts`. Blocks: `public-api` with an example, `keys` alone | Both can exist side by side |
| Plain CSS → Tailwind, shadcn/ui | `src/styles/`, class names, tokens from `DESIGN.md`. Check its scripts and styles against the policy in `start.ts` | Data, routes, logic |
| Loader → TanStack Query | Only for data that refreshes by itself. One client per router, never one per server | Loaders of the other pages |
| Logging → Sentry, Axiom | `quiet` in `start.ts` (server, send `forLog(error)`), `lib/pages.tsx` (browser), `connect-src` in `lib/policy.ts` | |
| Mail service (Resend → Postmark, SES, SMTP) | `sendMail` in `server/mail.server.ts` | What is sent (`words/mails.ts`) and when (`server/auth-options.server.ts`) |
| Slow or repeated work (mail after a booking, imports) | `bun run add jobs`: a table, written in the same transaction as the change, and an alarm when something is late. Never only after the answer: that work is lost when the server stops | The change itself |
| Files | `blocks/uploads/README.md`: a store outside (S3, R2), the browser uploads with a signed address, the database keeps the key | |
| Roles | In a customer's team: `blocks/teams/README.md`. Your own staff: `blocks/staff/README.md`. A table that names the account, asked in the query itself. Never a field a form could send | |

## Accounts and mail

`server/auth-options.server.ts` says how accounts work, `features/account/forms.tsx` has every form, and `words/mails.ts` every mail. In development a mail is printed in the terminal, and in browser tests `linkFor(page, person)` reads it.

- **A link in a mail only opens a page.** What it is for happens when somebody presses the button there, because programs that check mail open every link.
- **Never put a name into a mail.** Whoever signs up chooses it, and could write to strangers through you.
- **Deleting an account** deletes the rows that reference `user` with `onDelete: "cascade"`. Give every table with something personal such a reference. What stays without its author, such as the things of a company, takes `onDelete: "set null"`. Something that isn't only theirs must not vanish with them: a thing they have borrowed, an open invoice, a team without another owner. Leave out the cascade there, so the database refuses, and add a `leaving.server.ts` to the feature, with a line for it in `server/leaving.ts`. It clears what may go, and its `Expected` problem tells the person what to settle first. All of these lines happen together or not at all. Files and paid plans at other services are ended there too.
- **What works in somebody's name without their login** asks `mayAct(db, userId)` from `features/account/acting.server.ts` each time: an API key, a connected app, a schedule. A suspended person's login is closed, and these would otherwise go on. Who has to stop is said in `server/stops.ts`, and what has to be ended for them elsewhere in `server/halts.ts`.
- **Money put aside for a running answer** outlives the account, without a name (`usage_holds`). Otherwise somebody could start answers, delete the account and use up the limit that everybody shares.
- **Sign in with Google** appears when `GOOGLE_ID` and `GOOGLE_SECRET` are set. It opens an existing account only when its address was confirmed here, so nobody can wait for you with an account in your name. Somebody without a password sees that on the account page, and can delete the account within five minutes of signing in.
- **Another service, such as GitHub or Microsoft**, takes the same five places: its two settings in `env.server.ts`, `socialProviders` in `auth-options.server.ts`, its way back in `arrivals` (`account.ts`), a button in `forms.tsx` and its words. Copy the Google tests. Apple comes back with a POST from its own site, which `ownSite` in `start.ts` refuses, so let `callback/apple` through there.
- **A hook of the login service** may run in the middle of its transaction. Ask the database there with `getCurrentAdapter()` of Better Auth, never with `getDb()`: that waits for a second connection while it holds the first. `blocks/staff/README.md` has an example.
- **A new call to the login service** needs a line in `authCalls`, and its codes need sentences in `problems`.

## Security

What already holds, each with a test: the address after a login stays on this site, five login tries a minute per visitor, only the login calls in `authCalls` are answered, another site can't change anything here with a visitor's login, also not at an address in `api/`, and signing out ends the session on the server and in the other tabs. Whatever is written with `console.error` loses the values of its query first (`lib/log.server.ts`).

**Before a real launch:**

- **Know who hears what:** [PROVIDERS.md](PROVIDERS.md) says for each provider how long it keeps what people write and whether it trains on it. Two of them do until you opt out.
- **Only for your company, or your customers?** Anybody can open an account, until `SIGN_UP` says which domains and addresses may, and each account may spend money on answers. It needs mail. To ask something else, such as a table of customers, change `mayJoin` in `features/account/may-join.server.ts`. Somebody who leaves keeps their account until you suspend it: `bun run add staff`.
- **Connect mail:** set `MAIL_KEY` and `MAIL_FROM`. From then on an address has to be confirmed before its account opens, a lost password can be replaced, and the sign-up form no longer tells who has an account. Without them anybody can sign up with an address that isn't theirs, so never give rights by address.
- **Accounts worth stealing?** The login limit counts per visitor, so many visitors can try one account. `bun run add second-step` asks for a code after the password. The check for leaked passwords is a plugin of Better Auth.
- **Another host than Vercel or `deploy/`?** Limit the size of a request in front of the app. Caddy stops at 200 KB, Vercel at 4.5 MB, the login itself has no limit.

**Skills:** `blocks`, `brand`, `ship`, `climb` in `.agents/skills/`.
