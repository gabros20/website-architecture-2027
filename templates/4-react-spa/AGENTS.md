# AGENTS.md

A React app behind a login. It talks to an API that already exists; this project holds no data and no secrets.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `src/routes/` | One file per address (TanStack Router). `_signed-in.tsx` guards everything in `_signed-in/`, the folder is not part of the address |
| `src/routes/index.tsx`, `src/features/demo/`, `styles/explain.css`, `styles/demo.css` | The page that explains this template | <!-- example -->
| `src/lib/home.ts` | The page after the login |
| `src/features/<name>/` | One feature: `api.ts` (its queries and changes), schemas and logic with tests, its components |
| `src/lib/http.ts` | The one place that calls the API. Checks every answer against a schema. A form gets the refused fields in `error.fields`. FormData goes as it is, so files work. `createHttp(send)` makes one with another source: a test, sample data |
| `src/main.tsx` | Query and router. `failed` sees every error of the API once: a 401 leads to the login, and an error service goes there |
| `src/lib/` | Shared pieces: `Field`, the error and missing pages, `Progress` (the line at the top while something is on its way). Import `z` from `zod.ts` here, never from the package: it is Zod Mini, 14 KB smaller, set up for the security policy |
| `mock/api.ts` | A stand-in API in memory, for development and tests. Also the contract with the backend. It has the login, and each feature adds a file beside it. `mock/browser.ts` runs it inside the browser |
| `src/words/` | Every word of the app, one file per language, and the language store. `product.*.ts` has the name and the description: change it first |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this app only) |
| `tests/e2e/` | Browser tests. `pages.spec.ts` checks every page in `package.json` → `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

The print studio is the example: `features/loans`, `features/tools`, their two pages, `words/studio.*.ts`, `mock/studio.ts` and `tests/e2e/studio.spec.ts`. Lines in other files that belong to it end with `example`. A project made with `--blank` has none of it. <!-- example -->

## Add a feature

1. `mock/<name>.ts` answers its addresses, like the login in `mock/api.ts`, and gets a line there. That is the contract: agree on it with the backend.
2. `features/<name>/`: the schema of its data, `api.ts` with `queryOptions` and changes, logic with tests. Pass the `signal` of a `queryFn` on to `http`.
3. A page in `routes/_signed-in/`, a link in `_signed-in.tsx`, its address in `config.pages`, where every check finds it.
4. Its words in every language, and a browser test for the one path that must never break.
5. One line in `lib/contract.test.ts`, so the real API is held to the same schema.

## Rules

1. **Server data lives in Query, filters live in the address, the rest in `useState`.** No global store. A view that can be shared has to survive a reload.
2. **A route loads its data in `loader`** with `ensureQueryData`, and the component reads it with `useSuspenseQuery`. No `useEffect` to fetch.
3. **Every API answer has a Zod schema.** Never `fetch` outside `lib/http.ts`.
4. **The browser is not a guard.** Hiding a button protects nothing. The API checks every request.
5. **Logins stay in the API's httpOnly cookie.** Never put a token in `localStorage` or a `VITE_` variable: everything with that prefix is public.
6. **Change the contract in `mock/api.ts` first**, then write the test, see it fail, then the code.
7. **A change shows at once** and undoes only itself when the API refuses it. Write it into the query in `onMutate`, take only that back in `onError`, and ask again in `onSettled`, unless another change is still on its way. Keep the refusal in the page, by id: the row may be gone when it comes.
   `takeBack` and `useTakeBack` in `features/loans/api.ts` do all of it. <!-- example -->
8. A feature imports another feature only through its `api.ts` or its logic file.
9. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
10. Never edit generated files: `routeTree.gen.ts`, `tokens.css`, `vercel.json`, `wrangler.jsonc`, `public/_headers`, `deploy/Caddyfile`.

## Languages

One address serves every language. `?lang=en` wins, then the remembered choice, then English; `?lang` leaves the address once read. A component calls `useWords()`, a route's `head` calls `wordsNow()`. Never write a sentence in a component, a schema or an error: the schema and the API give codes. Dates, numbers and money go through `day`, `number` and `euros`. The app sends `accept-language`, so an API can answer with names in that language.

- **Add a language:** write a words file typed `Words`, and add it to `languages` and `useWords` in `words/index.ts`. The switch offers it by itself, and shows nothing while there is one language.
- **Remove Hungarian:** delete the `hu.ts` files, every line that ends with `hungarian`, its addresses in `config.pages`, and `language.spec.ts`. A new project made with `--english` starts without it. <!-- hungarian -->

## Commands

| | |
| --- | --- |
| `bun run dev` | The app with the stand-in API (password `sample`). With `API_URL` in `.env`: your API |
| `bun run check` | After every edit: types, lint, format, unit tests, generated files |
| `bun run ci` | Check, build, weight limits, browser tests. Runs by itself when you push `main` (`.githooks/pre-push`), and nowhere else: GitHub tests nothing |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run format` | Fixes formatting |
| `bun run generate` | After changing `DESIGN.md` or `config.hosting` |

## Where the data comes from

| Where | Data | What you set |
| --- | --- | --- |
| Your computer | The sample API, in the dev server | Nothing. `API_URL` in `.env` for a real one |
| Tests | The sample API, new for every test | Nothing |
| Preview or demo | The sample API, inside the browser. Each tab has its own data | `VITE_SAMPLE_DATA=true` for the build |
| Live | Your API | See below |

Never set `VITE_SAMPLE_DATA` for the live site: anyone can sign in to the sample. `CONTRACT_URL=https://… bun test contract` checks that your API gives the answers the schemas expect.

## Connect a real API

- **Same domain (best):** set `config.hosting.api` to the API's origin and run `bun run hosting`. Vercel and Caddy forward `/api/*`. On Cloudflare, put a Worker route on `/api/*`. The API checks every request, counts login tries and refuses changes from other sites: this app can do none of that.
- **A session that ends** takes a form with it that nobody has sent. With long forms keep a draft in `sessionStorage`, and never one with something secret in it.
- **Another origin:** set `VITE_API_URL` (for Docker in `deploy/.env`, because `.env` never goes into an image), add the origin to `config.hosting.csp` → `connect-src`, and allow this site with credentials in the API's CORS settings.
- **A provider with its own client** (Supabase, Convex, Firebase): use it inside the `api.ts` files. Schemas, routes and components stay as they are.

## Change a part

Each part has one place. Change it there and keep the rest.

| Part | Where | What stays |
| --- | --- | --- |
| `fetch` → GraphQL, tRPC, a generated client | `lib/http.ts` and the `api.ts` files. Keep `HttpError`, `main.tsx` reads its status | Query, routes, components |
| Cookie login → Clerk, Auth0 | `features/session/api.ts`, `routes/login.tsx`. With tokens: added in `lib/http.ts`, kept in memory | The guard in `_signed-in.tsx` |
| Plain CSS → Tailwind, shadcn/ui | `src/styles/`, class names, tokens from `DESIGN.md`. Check it against `config.hosting.csp` | Data, routes, logic |
| Long forms → TanStack Form, React Hook Form | The component. Its Zod schema works in both | The schema and its messages |
| A download from the API | A plain link: `<a href="/api/export" download>`. The browser sends the cookie and shows the progress | |
| Thousands of rows | Page, search and sorting in the address, in `loaderDeps` and in the query key, done by the API. It also sends the counts, because the browser no longer has every row. The router keeps the old page on the screen until the new one is there. A change that shows at once then goes into every loaded page: `setQueriesData` | The table |
| Live updates | A socket or `EventSource` that calls `invalidateQueries`. Not a second store | Every component |
| Errors → Sentry | `failed` in `main.tsx`, `lib/pages.tsx`, `connect-src` in `config.hosting.csp` | |
| Phone app | It uses the same API. Schemas and `api.ts` can move into a shared package once that app exists | |

**Skills:** `brand`, `ship`, `climb` in `.agents/skills/`.
**Outgrown?** When the app needs its own database or public pages that search engines read, use `climb` to go to `5-tanstack-start-fullstack`.
