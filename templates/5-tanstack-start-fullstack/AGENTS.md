# AGENTS.md

Public pages, accounts and a database in one project. The server renders each page, then React takes over in the browser.

## Where things are

| Path | What it is |
| --- | --- |
| `src/routes/` | One file per address (TanStack Start). `routes/api/` answers with data instead of a page |
| `src/features/<name>/` | One feature: `functions.ts` (what the browser may call), `store.server.ts` (its queries), logic with tests, components |
| `src/routes/index.tsx`, `src/features/demo/`, `styles/explain.css`, `styles/race.css` | The page that explains this template, with a live booking race. A project made with `--blank` starts without it |
| `src/words/` | Every sentence a visitor reads, one file per language. `home.*.ts` is the front page. See Languages |
| `src/server/` | Database, schema, login and settings. Never reaches the browser |
| `src/start.ts` | Runs around every request: security headers, the cross-site check, hiding internal errors |
| `src/lib/` | Shared pieces: `Field`, `seo`, `Expected`, the error and missing pages. Import `z` from `zod.ts` here, never from the package: it is Zod Mini, 14 KB smaller, set up for the security policy |
| `drizzle/` | Database migrations, made by `bun run db:generate` |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `tests/e2e/` | Browser tests against the built server. `pages.spec.ts` checks every page in `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

## Rules

1. **Every server function is a public address.** Anyone can call it with anything. Give it `.validator(schema)`, and `.middleware([signedIn])` when it needs an account.
2. **A query for one person filters by that person's id**, in the query itself. A guard in `beforeLoad` only decides what to show.
3. **Files that touch the database or a secret end in `.server.ts`.** The build stops when the browser would load one.
4. **Let the database keep the promise.** A rule that must hold when two people click at once is a key or a constraint, not an `if`. See `bookedDays`.
5. **`throw new Expected("code")` for problems a visitor can fix**, and add the sentence for that code to `problems` in every words file. Any other error is logged, and the visitor sees a general sentence. Zod messages are codes too.
6. **A route loads its data in `loader`.** After a change call `router.invalidate()`. Add TanStack Query when something has to refresh by itself.
7. **Write the test first and see it fail.** Logic gets a unit test, queries a test on the in-memory Postgres, behaviour a browser test.
8. A migration must work with the version that is still running: add first, remove one release later. Never edit one that was released.
9. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
10. Never edit generated files: `routeTree.gen.ts`, `tokens.css`.

## Languages

English has no prefix, Hungarian is under `/hu/`, with the same paths. The routes know only `/tools`: the `rewrite` option in `router.tsx` takes the prefix off and puts it back, so write links as usual. A page has one language, and the switch in the header loads the other one.

- **Words:** `useWords()` in a component, `match.context.words` in `head`. `en.ts` sets the shape, so a key missing elsewhere fails `check`. Only the Hungarian visitor downloads `hu.ts`.
- **Errors:** the server and Better Auth send codes, `problem()` turns them into sentences. An unknown code gets the general one.
- **Sample machines:** the database is English. `machines` in `hu.ts` translates them by id and falls back to the database.
- **Add a language:** write `xx.ts` and `home.xx.ts`, add it to `others` and `names` in `words/index.ts`, draw `public/share.xx.png`, add it to `saved` in `routes/index.tsx`, and add its pages to `config.pages`.
- **Remove one:** undo the same places. With only English the switch disappears by itself. Delete `tests/e2e/languages.spec.ts` and the Hungarian tests.
- **Share picture:** `bun run share` writes `public/share.png`. For another language run it with that headline, rename the result to `share.xx.png` and run it again for English.

## Commands

| | |
| --- | --- |
| `bun run dev` | Local site with its own database in `.data/`. Nothing to install or start |
| `bun run check` | After every edit: types, lint, format, unit and database tests, generated files |
| `bun run ci` | Before a push: check, build, weight limits, browser tests |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run db:generate` | After changing `src/server/schema.ts`. Read the SQL it writes |
| `bun run db:migrate` | Updates the database in `DATABASE_URL` |
| `bun run format`, `share`, `generate` | Formatting, the share image, the tokens |

## Hosts and providers

- **Database:** any Postgres through `DATABASE_URL`. Neon, Supabase, RDS and your own server need no code change.
- **Vercel:** set the three settings from `.env.example`. The build updates the database first, so give previews a database of their own.
- **Your server:** `deploy/compose.yml` runs the app, Postgres, Caddy and a daily backup. See `deploy/VPS.md`.
- **Cloudflare:** `NITRO_PRESET=cloudflare_module bun run build`. Workers may not share a database connection between requests, so `getDb()` has to open one per request through Hyperdrive. That part is not in this template.
- **Another login service** (Clerk, WorkOS, Supabase Auth): replace `src/server/auth.server.ts` and `currentUser()` in `features/account/functions.ts`. Everything else asks `signedIn`.

**Before a real launch:** connect a mail provider in `auth.server.ts` for password resets and address checks.

**Skills:** `brand`, `ship`, `climb` in `.agents/skills/`.
