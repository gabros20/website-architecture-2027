# AGENTS.md

Public pages, accounts and a database in one Next.js project (App Router). Pages read the database on the server. Changes are Server Actions.

Next.js changes fast. Its docs for the installed version are in `node_modules/next/dist/docs/`: read the page you need there before you write code.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `src/app/[lang]/` | The pages and the layout. `app/api/` answers with data instead of a page |
| `src/features/<name>/` | One feature: `tables.server.ts` (its tables), `store.server.ts` (its queries, with the columns a visitor may see), `read.server.ts` (what a page may read), `actions.ts` (what the browser may call), logic with tests, components |
| `src/features/account/page.server.ts` | `visitor(path)`, the first line of a page that needs an account |
| `src/lib/brand.ts` | The name of the product |
| `src/app/[lang]/page.tsx`, `src/features/demo/`, `styles/explain.css`, `styles/race.css` | The page that explains this template, with a live booking race. A project made with `--blank` starts without it | <!-- example -->
| `src/words/` | Every sentence a visitor reads, one file per language. `home.*.ts` is the front page. See Languages |
| `src/server/` | Database, schema, login and settings. Never reaches the browser |
| `src/instrumentation.ts` | Runs when the server starts: without its settings it stops and names them. Logs where an error happened |
| `src/proxy.ts` | Runs before every page: the language, the security policy, the cross-site check |
| `next.config.ts` | The other security headers, size limits, what goes into the server's folder |
| `src/lib/` | Shared pieces: `Form`, `useChange`, `Sure`, `useTime` (a date in the hours of whoever reads it), `Copy`, `policyFor` (what a page may load, and from where), `Progress`, `Link`, `Field`, `seo`, `Expected`. Import `z` from `zod.ts` here, never from the package: it is Zod Mini, smaller and set up for the security policy |
| `drizzle/` | Database migrations, made by `bun run db:generate` |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `tests/e2e/` | Browser tests against the built server. `pages.spec.ts` checks every page in `config.pages`. What no page can make, such as somebody from the staff, a file in `seeds/` puts into the database before the server starts: see `scripts/fill.ts` |
| `DESIGN.md` | Every design value. See the `brand` skill |

The print studio is the example. Its files are `features/catalogue`, `features/reservations`, `features/demo`, the tools and `my` pages, `words/studio.*.ts` and three stylesheets. Lines in other files that belong to it end with `example`. A project made with `--blank` has none of it. <!-- example -->

## Add a feature

1. `features/<name>/tables.server.ts`, and a line for it in `server/schema.ts`. Write the name of a column of two words yourself, `text("added_by")`, or it is called `addedBy` in the database. `bun run db:generate` writes the migration. Read it.
2. `store.server.ts` with its queries, each one with the `Db` as its first argument, and a test beside it on `openPglite("memory")`.
3. `read.server.ts` for pages and `actions.ts` for changes. Both find out by themselves who asks.
4. A page in `app/[lang]/`. A private one starts with `await visitor("/its-path")`. A public one goes into `sitemap.ts` and `config.pages`, where every check finds it.
5. Its words in every language, and a browser test for the one path that must never break.

A project made with `--blank` has only `features/account` to copy from. The block in `.agents/skills/blocks/forms/` shows the whole way, also when you don't add it: a table, its queries and tests, an action, a form, a page that not everybody may see, and a browser test.

**Look here before you write your own.** `bun run add` lists what is tested and ready: a contact form, booking a time, jobs that are tried for days, limits, mail over SMTP, teams, a staff area, a new email address for an account, notices, webhooks, long lists, selling a course or a plan with Stripe, credits, errors that somebody hears of, an API with keys, uploads, AI answers. `bun run add <name>` puts one in with everything it needs, and `--dry-run` shows it first. The `blocks` skill has the reasons.

## Rules

1. **Every Server Action is a public address.** Anyone can call it with anything. Make it with `change(schema, work)` from `features/account/change.server.ts`: it checks the person and the input first. An action without an account needs both checks written by hand.
2. **A read or a change for one person finds out by itself who asks** (`signedIn()`), and filters by that id in the query. `proxy.ts`, a layout and a `redirect` in a page only decide what to show.
3. **Files that touch the database or a secret end in `.server.ts` and import `server-only`.** The build stops when the browser would load one. Give a client component only the fields it shows: every prop is in the page's source.
4. **Let the database keep the promise.** A rule that must hold when two people click at once is a key or a constraint, not an `if`. Where a count decides, like "ten at most", lock the row that they belong to with `for("no key update")`. The plain `for("update")` also holds up everybody who only points to that row, and two of them can end up waiting for each other. What two people can edit has a `version`: the page sends the one that it showed, the `where` asks for it, and whoever comes second gets `changed` and loses nothing of the first.
5. **`throw new Expected("code")` for problems a visitor can fix**, and add the sentence for that code to `problems` in every words file. Any other error is logged, and the visitor sees a general sentence. Zod messages are codes too.
6. **Nothing is cached until you say so.** Every page is made for its request, see Caching. `change` refreshes all pages, also those the browser has loaded before.
7. **Read data before the first `<Suspense>` or `loading.tsx` when it decides the status.** Once a page has started to stream, `notFound()` answers 200 and `redirect()` runs in the browser.
8. **Write the test first and see it fail.** Logic gets a unit test, queries a test on the in-memory Postgres, behaviour a browser test.
9. A migration must work with the version that is still running: add first, remove one release later. Never edit one that was released. `db:migrate` never lets the site wait behind it for a busy table: it tries for a minute and a half, then stops with nothing changed.
10. A button that needs React stays off until React is there: `disabled={!useReady()}`. An early click is lost otherwise. While its answer is on the way, the button is off and the line at the top shows. `Form` does all of it for a form, with what is wrong under each field. `useChange()` does it for a button: `change` runs, `off` goes into `disabled`, `wrong` shows the line or the problem. `Sure` asks before something is gone for good. `<Progress />` is for everything else. `Link` shows it by itself. Every form also has `method="post"`, so its fields can never get into the address.
11. A new file in `public/` goes into the `matcher` of `proxy.ts`, or it is taken for a page.
12. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`. Never edit `tokens.css`: it is generated.

## Languages

English has no prefix, every other language is under its code, such as `/de/about`, with the same paths. All pages live in `app/[lang]`: `proxy.ts` shows `/about` from `/en/about`, and `/en/about` itself is not an address.

- **Links:** `Link` from `lib/Link.tsx` with `href="/about"`. It adds the language. For an address you build yourself use `localize(path, locale)`.
- **Words:** `await getWords()` in a page, a layout or `generateMetadata`. A client component gets the sentences it shows as props, and never a function. `en.ts` sets the shape, so a key missing elsewhere fails `check`.
- **Errors:** actions and Better Auth send codes, `useProblem()` turns them into sentences. An unknown code gets the general one.
- **Sample machines:** the database is English. `machines` in `hu.ts` translates them by id and falls back to the database. <!-- example -->
- **Add a language:** write `xx.ts`, `home.xx.ts` and `account.xx.ts`, add it to `words/locales.ts`, `words/index.ts`, `words/mails.ts` and `app/global-error.tsx`, draw `public/share.xx.png` and add it to the `matcher`, add it to `more` in `app/[lang]/page.tsx`, and add its pages to `config.pages`.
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
| `bun run db:migrate` | Updates the database in `DATABASE_URL`. Every deployment runs it |
| `bun run db:seed` | Puts the sample machines into it. Once, by hand, if you want them | <!-- example -->
| `bun run format`, `share`, `generate` | Formatting, the share image, the tokens |

## Hosts

- **Vercel:** set the settings from `.env.example`. A deployment builds first, then updates the database. Give previews a database of their own, or a branch changes the live one.
- **Your server:** `deploy/compose.yml` runs the app, Postgres, Caddy and a daily backup. See `deploy/VPS.md`. `bun run build` puts the whole app into `.next/standalone`.
- **Several servers:** run the same image on all of them. The key that protects the actions is made by the build, so two builds of the same code do not understand each other. A tab from before a deployment calls actions that are gone, so it loads its page again: give every action `.catch(lost)` from `lib/lost.ts`.
- **Two proxies in front** (a CDN, then your own): login tries are counted by visitor address. Name them in `TRUSTED_PROXIES`, or everybody shares one counter.
- **Connections:** each running server opens up to ten (`DATABASE_CONNECTIONS`). Many servers need the pooler address of the database.

## Caching

`await connection()` in the layout makes every page wait for its visitor. The header shows their name, and the security policy allows only scripts that carry the random value of this one answer. A page prepared at build time has no such value, so its scripts would not run.

- **Data that is the same for everyone and slow to read:** cache the read with `unstable_cache` and a tag, and call `revalidateTag` after a change. Never cache anything that depends on who asks.
- **Public pages that must come from a CDN:** put them into a layout of their own without `connection()` and without the header's account part, and give them a policy without a random value.
- **`cacheComponents`** (the successor of all this) stays off. With it every page starts to stream at once, so a missing record answers 200 instead of 404, and Next.js says that a policy with random values does not work with prepared page parts. Look at it again when Next.js makes it the only way.

## Change a part

Each part has one place. Change it there and keep the rest. Do not add a layer "to be able to swap later".

| Part | Where | What stays |
| --- | --- | --- |
| Postgres host (Neon, Supabase, RDS, your own) | `DATABASE_URL` | All code |
| Drizzle → Kysely, Prisma, SQL | `store.server.ts` files, `server/schema.ts`, `server/db.server.ts`, `drizzle/`, both `db:` scripts, the adapter in `auth-options.server.ts` | Actions, pages, components, the tests' cases |
| Better Auth → Clerk, WorkOS, Supabase Auth | `server/auth*.server.ts`, `app/api/auth/`, `app/api/session/`, `features/account/` (`user.server.ts` answers who is asking). Move the accounts | `signedIn`, `change` and everything that uses them |
| Actions → a public API, also for a phone app | Add a file in `app/api/`. Check the user with `signedIn()`, the input with the same schema, and call the same `store.server.ts`. Blocks: `public-api` with an example, `keys` alone | Both can exist side by side |
| Plain CSS → Tailwind, shadcn/ui | `src/styles/`, class names, tokens from `DESIGN.md`. Check its scripts and styles against the policy in `proxy.ts` | Data, pages, logic |
| Own words → next-intl | `src/words/`, `lib/Link.tsx`, `proxy.ts`. Worth it with translators or many languages | Pages and features, apart from the words |
| Plain `<img>` → `next/image` | `images` in `next.config.ts`, and `sharp` out of `outputFileTracingExcludes`. Name the exact hosts, never a wildcard | |
| Logging → Sentry, Axiom | `change.server.ts` and `instrumentation.ts` (server, send `forLog(error)`), `error.tsx` (browser), `connect-src` in `lib/policy.ts` | |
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
- **The example of that:** `letGo` in `features/reservations`. Bookings ahead are cancelled with the account, and while a machine is out, the account stays and the loan can't be cancelled. <!-- example -->
- **Sign in with Google** appears when `GOOGLE_ID` and `GOOGLE_SECRET` are set. It opens an existing account only when its address was confirmed here, so nobody can wait for you with an account in your name. Somebody without a password sees that on the account page, and can delete the account within five minutes of signing in.
- **Another service, such as GitHub or Microsoft**, takes the same five places: its two settings in `env.server.ts`, `socialProviders` in `auth-options.server.ts`, its way back in `arrivals` (`account.ts`), a button in `forms.tsx` and its words. Copy the Google tests. Apple comes back with a POST from its own site, which `proxy.ts` refuses, so let `callback/apple` through there.
- **A hook of the login service** may run in the middle of its transaction. Ask the database there with `getCurrentAdapter()` of Better Auth, never with `getDb()`: that waits for a second connection while it holds the first. `blocks/staff/README.md` has an example.
- **A page never moves the end of a session on**, because it can't send a cookie. `WatchAccount` in the header does, through `api/session`, once a day.
- **A new call to the login service** needs a line in `authCalls`, and its codes need sentences in `problems`.

## Security

What already holds, each with a test: the address after a login stays on this site, five login tries a minute per visitor, only the login calls in `authCalls` are answered, another site can't change anything here with a visitor's login, also not at an address in `api/`, and signing out ends the session on the server and in the other tabs. Whatever is written with `console.error` loses the values of its query first (`lib/log.server.ts`).

One person has ten bookings at a time at most (`MOST_AT_ONCE`), also when they click at once. <!-- example -->

**Before a real launch:**

- **Only for your company, or your customers?** Anybody can open an account, until `SIGN_UP` says which domains and addresses may. It needs mail. To ask something else, such as a table of customers, change `mayJoin` in `features/account/may-join.server.ts`. Somebody who leaves keeps their account until you suspend it: `bun run add staff`.
- **Connect mail:** set `MAIL_KEY` and `MAIL_FROM`. From then on an address has to be confirmed before its account opens, a lost password can be replaced, and the sign-up form no longer tells who has an account. Without them anybody can sign up with an address that isn't theirs, so never give rights by address.
- **Delete `features/demo/`.** Its race writes to the database for anybody. A project made with `--blank` starts without it. <!-- example -->
- **Accounts worth stealing?** The login limit counts per visitor, so many visitors can try one account. `bun run add second-step` asks for a code after the password. The check for leaked passwords is a plugin of Better Auth.
- **Another host than Vercel or `deploy/`?** Limit the size of a request in front of the app. Caddy stops at 200 KB, Vercel at 4.5 MB, the login itself has no limit.

**Skills:** `blocks`, `brand`, `ship`, `climb` in `.agents/skills/`.
