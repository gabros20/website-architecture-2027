# Vite + vanilla TypeScript

Stone 1 of the [template collection](../../README.md). A few pages in plain HTML with TypeScript, npm packages and hot reload. The result is static files.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests. Without it they use your Google Chrome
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

## Where it stops

- You write each page yourself, and its header with it.
- There is no server. A form needs an address outside: one app made from `5-tanstack-start-fullstack` with `bun run add forms` takes those of many websites.
- Texts are files in the project. Nobody can change them in the browser.
- **Take another one when** you copy a page for the fifth time, or a second language comes: `2-astro-vanilla`. When people sign in: `4-react-spa` with an API that exists, `5-tanstack-start-fullstack` without one.

## Build on it

- **A page, a language, something from another site:** `AGENTS.md` has the steps for each.
- **Something that moves** is a file in `src/elements/`. It loads only on pages that contain its tag.
- **Keep:** a page makes sense without scripts, and what it calculates is a plain function in `src/lib/` with a test.

`AGENTS.md` has the folder map, the rules and the commands.
