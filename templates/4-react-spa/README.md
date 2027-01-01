# React app

Stone 4 of the [template collection](../../README.md). An app behind a login on top of an API you already have. The build is static files, so it runs on any host.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests. Without it they use your Google Chrome
bun run dev                        # works at once, with a stand-in API. The password is "sample"
```

**Good for** a dashboard, an admin, an internal tool.
**Not for** public pages that search engines should read (`2-astro-vanilla`, `3-astro-react-islands`), or when the data is yours too (`5-tanstack-start-fullstack`).

## What is inside

- React with TanStack Router and Query: typed addresses, data loaded before the page shows, filters that survive a reload.
- Login, a guarded area, a list with search, a form in a dialog, a change that shows at once and undoes itself on an error.
- A stand-in API, so you can build and test before the backend is ready. `VITE_SAMPLE_DATA=true` puts it into a build, for a preview without a backend.
- English and Hungarian, switched in the header. Hungarian loads only for those who choose it.
- The start page explains the template and lets you try it.
- The house design system in light and dark. Replace the brand in `DESIGN.md`.
- Unit tests, browser tests on a phone and a desktop with their own data each, accessibility checks, weight limits.
- One hosting policy for Vercel, Cloudflare and your own server ([deploy/VPS.md](deploy/VPS.md)).

## Where it stops

- It has no data and keeps no secrets. Your API checks every request, counts login tries and refuses other websites. This app can do none of that.
- The stand-in API lets everybody in. It is for building and testing.
- Search engines find nothing here.
- The list loads all its rows. For thousands of them `AGENTS.md` says what to change.
- **Take another one when** nobody has written the API yet, or search engines should find a page: `5-tanstack-start-fullstack`. When it is only a website, take `2-astro-vanilla`. That is cheaper to run and to keep.

## Build on it

- **A feature** begins in `mock/`: what the API answers is agreed there first. Then come the schema, the page and the test.
- **Another way to the data,** such as GraphQL or Supabase, stays inside of `lib/http.ts` and the `api.ts` files.
- **Keep:** every answer of the API has a schema, and `lib/contract.test.ts` holds the real one to it.

`AGENTS.md` has the folder map, the rules, the commands and how to connect your API.
