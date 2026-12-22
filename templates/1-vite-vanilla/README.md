# Vite + vanilla TypeScript

Stone 1 of the [template collection](../../README.md). A few pages in plain HTML with TypeScript, npm packages and hot reload. The result is static files.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests
cp .env.example .env               # your public address
bun run dev
```

**Good for** a small site, a campaign, a WebGL piece, a prototype that has to be fast.
**Not for** many pages of the same kind, or lots of translated content. That is `2-astro-vanilla`.

## What is inside

- A start page that explains the stack with a working booklet planner: sheets drawn live, a booklet that turns its pages, and a print of every sheet. `--blank` leaves the explanation out.
- English and Hungarian from one set of pages: each language is a words file, and the build writes finished HTML for both.
- Pages that turn into each other, with a few lines of CSS.
- Shared header, footer and share tags without a framework, plus a sitemap and robots file.
- Custom elements that load only on the pages that use them.
- The house design system in light and dark. Replace the brand in `DESIGN.md`.
- Unit tests, browser tests on a phone and a desktop, accessibility checks on every page, weight limits.
- One hosting policy for Vercel, Cloudflare and your own server ([deploy/VPS.md](deploy/VPS.md)).

`AGENTS.md` has the folder map, the rules and the commands.
