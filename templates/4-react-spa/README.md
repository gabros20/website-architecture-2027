# React app

Stone 4 of the [template collection](../../README.md). An app behind a login on top of an API you already have. The build is static files, so it runs on any host.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests
bun run dev                        # works at once, with a stand-in API. The password is "toolshed"
```

**Good for** a dashboard, an admin, an internal tool.
**Not for** public pages that search engines should read (`2-astro-vanilla`, `3-astro-react-islands`), or when the data is yours too (`5-tanstack-start-fullstack`).

## What is inside

- React with TanStack Router and Query: typed addresses, data loaded before the page shows, filters that survive a reload.
- Login, a guarded area, a list with search, a form in a dialog, a change that shows at once and rolls back on an error.
- A stand-in API, so you can build and test before the backend is ready.
- The house design system in light and dark. Replace the brand in `DESIGN.md`.
- Unit tests, browser tests on a phone and a desktop with their own data each, accessibility checks, weight limits.
- One hosting policy for Vercel, Cloudflare and your own server ([deploy/VPS.md](deploy/VPS.md)).

`AGENTS.md` has the folder map, the rules, the commands and how to connect your API.
