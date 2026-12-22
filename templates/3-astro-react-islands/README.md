# Astro + React islands

Stone 3 of the [template collection](../../README.md). A content site in Astro with a few React parts. The pages are static HTML, and React loads only where something has state.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests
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

`AGENTS.md` has the folder map, the rules and the commands.
