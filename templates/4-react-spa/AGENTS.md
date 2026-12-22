# AGENTS.md

A React app behind a login. It talks to an API that already exists; this project holds no data and no secrets.

## Where things are

| Path | What it is |
| --- | --- |
| `src/routes/` | One file per address (TanStack Router). `_staff.tsx` guards everything in `_staff/` |
| `src/features/<name>/` | One feature: `api.ts` (its queries and changes), schemas and logic with tests, its components |
| `src/lib/http.ts` | The one place that calls the API. Checks every answer against a schema |
| `src/lib/` | Shared pieces: `Field`, the error, missing and waiting pages. Import `z` from `zod.ts` here, never from the package: it is Zod Mini, 14 KB smaller, set up for the security policy |
| `mock/api.ts` | A stand-in API in memory, for development and tests. Also the contract with the backend |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this app only) |
| `tests/e2e/` | Browser tests. `pages.spec.ts` checks every page in `package.json` → `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

## Rules

1. **Server data lives in Query, filters live in the address, the rest in `useState`.** No global store. A view that can be shared has to survive a reload.
2. **A route loads its data in `loader`** with `ensureQueryData`, and the component reads it with `useSuspenseQuery`. No `useEffect` to fetch.
3. **Every API answer has a Zod schema.** Never `fetch` outside `lib/http.ts`.
4. **The browser is not a guard.** Hiding a button protects nothing. The API checks every request.
5. **Logins stay in the API's httpOnly cookie.** Never put a token in `localStorage` or a `VITE_` variable: everything with that prefix is public.
6. **Change the contract in `mock/api.ts` first**, then write the test, see it fail, then the code.
7. A feature imports another feature only through its `api.ts` or its logic file.
8. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
9. Never edit generated files: `routeTree.gen.ts`, `tokens.css`, `vercel.json`, `wrangler.jsonc`, `public/_headers`, `deploy/Caddyfile`.

## Commands

| | |
| --- | --- |
| `bun run dev` | The app with the stand-in API (password `toolshed`). With `API_URL` in `.env`: your API |
| `bun run check` | After every edit: types, lint, format, unit tests, generated files |
| `bun run ci` | Before a push: check, build, weight limits, browser tests |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run format` | Fixes formatting |
| `bun run generate` | After changing `DESIGN.md` or `config.hosting` |

## Connect a real API

- **Same domain (best):** set `config.hosting.api` to the API's origin and run `bun run hosting`. Vercel and Caddy forward `/api/*`. On Cloudflare, put a Worker route on `/api/*`.
- **Another origin:** set `VITE_API_URL`, add the origin to `config.hosting.csp` → `connect-src`, and allow this site with credentials in the API's CORS settings.
- **A provider with its own client** (Supabase, Convex, Firebase): use it inside the `api.ts` files. Schemas, routes and components stay as they are.

**Skills:** `brand`, `ship`, `climb` in `.agents/skills/`.
**Outgrown?** When the app needs its own database or public pages that search engines read, use `climb` to go to `5-tanstack-start-fullstack`.
