# Astro + React islands

Stone 3 of the [template collection](../../README.md). A content site in Astro with a few React parts. The pages are static HTML, and React loads only where something has state.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests. Without it they use your Google Chrome
cp .env.example .env               # your public address and the form endpoint
bun run dev
```

**Good for** a catalogue with a configurator, a marketing site with a booking form, docs with live examples.
**Not for** sites without app-like parts (`2-astro-vanilla` sends no React), or apps behind a login (`4-react-spa`).

## What is inside

- A start page that explains the stack: a meter shows when React arrives, and a switch marks the React parts. `--blank` leaves it out.
- English at `/` and Hungarian under `/hu/`, with a switch, `hreflang` and both in the sitemap.
- A catalogue from a checked JSON file, one page per item, sitemap, share tags and structured data.
- Two islands that share one plan, and a reservation form that posts to any backend, or to none with `PUBLIC_SAMPLE_DATA=true`.
- A strict security policy with a hash for every inline script.
- The house design system in light and dark. Replace the brand in `DESIGN.md`.
- Unit tests, browser tests on a phone and a desktop, accessibility checks, weight limits.
- One hosting policy for Vercel, Cloudflare and your own server ([deploy/VPS.md](deploy/VPS.md)).

## Where it stops

- The form sends to an address that you bring. One app made from `5-tanstack-start-fullstack` with `bun run add forms` can be that.
- The catalogue is a file, so another entry is a release. A loader for your own source goes into `src/content.config.ts`.
- What a visitor collects stays in their browser. There are no accounts.
- **Take another one when** what somebody collected should be there on their other device too. That needs an account: `5-tanstack-start-fullstack`, or `4-react-spa` when an API has the accounts.

## Build on it

- **A page, a collection, an island:** "Add something" in `AGENTS.md` has the steps for each.
- **Two islands that know of each other** share a plain `.ts` file with the state.
- **Keep:** HTML first and an island last. Count the kilobytes of a page before and after a new one.

`AGENTS.md` has the folder map, the rules and the commands.
