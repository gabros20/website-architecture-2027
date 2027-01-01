# Vanilla + Astro

Stone 2 of the [template collection](../../README.md). For websites with many pages of the same kind, several languages, and content that agents and people edit as files. Visitors get plain HTML, CSS and JavaScript; Astro is only the build step. The demo content explains the template itself, under the name "Paperweight". `bun run new 2-astro-vanilla my-site --blank` in the collection leaves it out and starts with three short pages and one example work.

**Live demo:** https://web-templates-astro.vercel.app

## Quick start

You need Node 24 and pnpm 10.

```bash
pnpm install                                            # also turns on the git hooks
pnpm exec playwright install chromium firefox webkit    # once, for the browser tests
pnpm dev
```

Then open the address Astro prints. A few pages exist only in dev and in preview builds:

- `/_specimen`: every section type with stress content, in every theme.
- `/lab/shaders`: the shader lab.
- `/lab/benchmarks/3d-scroll`: the chair section against the same section in Next.js + React Three Fiber (numbers from the collection repo, `bench/3d-scroll`).

To build the preview version and serve it the way a CDN would (brotli, the hosting headers, a 404 per language):

```bash
PUBLIC_PREVIEW=1 pnpm build    # preview build: includes drafts, /_specimen and the lab
pnpm preview                   # serves dist/ at http://127.0.0.1:4321
```

## What you get

| | Measured on the starter (simulated mobile, median of five Lighthouse runs) |
| --- | --- |
| JavaScript before first interaction | 8.5 KB on home, 9.3 KB on Effects, 6.9 KB on the rung with a scene, 1.6 KB on the other rungs, 1 KB on contact (budgets: 60, 60, 60, 10) |
| CSS | 3.7 KB on every page, 11.7 KB per page at most (budgets: 10 and 30) |
| Lighthouse | 100 performance, accessibility, best practices and SEO on the six audited pages; home LCP 1.58 s, CLS 0 |
| 3D | Six OGL scenes, 13.8–15.5 KB each once activated, none before its poster has painted; a scroll-turned GLB chair |
| Languages | Hungarian and English, with translated URLs, `hreflang`, Markdown twins and `llms.txt` |

## Common commands

The full list is in [`AGENTS.md`](AGENTS.md).

| Command | What it does |
|---------|--------------|
| `pnpm dev` | Local dev server |
| `pnpm check` | Tokens, fluid sizes, hosting configs, content lint and checks, ESLint, stylelint, guard, `astro check`, unit tests |
| `pnpm build` | Generates the tokens, then runs `astro build` into `dist/` |
| `pnpm test:site` | Tests the built `dist/`: HTML validation, budgets, fonts, Playwright, screenshots |
| `pnpm verify` | The release gate: `check --release`, one build, `test:site`, then the fixture suite |
| `pnpm ci:local` | The whole pipeline: `verify`, Firefox and WebKit, Lighthouse CI, a manifest of the tested build |
| `pnpm budget` | Weight per template, compared with `budgets.json` |
| `pnpm hosting` | Writes every host's config from `lib/hosting.ts` |
| `pnpm smoke <origin>` | Checks a running site against the hosting policy |
| `pnpm work:new <id>` | A new case study draft in both languages |
| `pnpm media:push <file> --id <id> --alt-hu "…" --alt-en "…"` | Adds an image under an immutable key |
| `pnpm i18n:status` | Translation state across Hungarian and English |

## CI runs locally

There is no hosted CI. `pnpm install` sets `core.hooksPath`, and then:

- **pre-commit** runs the fast checks.
- **pre-push** runs `pnpm ci:local` on any push that updates `main`, and refuses the push if anything fails. It runs only when the working tree is exactly the commit being pushed, so what is tested is what ships.

Details are in [ADR 0010](docs/decisions/0010-local-ci.md).

## Deploying

The output is static files. One policy ([`lib/hosting.ts`](lib/hosting.ts)) defines redirects, the trailing slash, a 404 per language, security headers, caching and compression. `pnpm hosting` writes each host's config from it:

| Host | Deploy | Config |
| --- | --- | --- |
| Vercel (the demo) | Push to `main` | `vercel.json`; the build writes `.vercel/output` |
| Cloudflare Workers | `cf deploy` | `wrangler.jsonc`, `public/_headers`, `public/_redirects` |
| Netlify | `netlify deploy --dir=dist --prod` | `netlify.toml`, `public/_headers`, `public/_redirects` |
| VPS | rsync `dist/` to `/srv/site/dist` | `deploy/nginx.conf` or `deploy/Caddyfile` |

After a deploy, `pnpm smoke https://your.domain` checks the result. Before the first real release, set `origin` in `content/site.json`: release mode rejects placeholders.

## Where it stops

- Content is files in git. There is no editor in the browser for people who don't work with git.
- There is no server. A form needs an address outside: one app made from `5-tanstack-start-fullstack` with `bun run add forms` takes those of many websites.
- There is no React in it.
- **Take another one when** a part of a page has so much state that you write your own little React, such as a configurator with ten options: `3-astro-react-islands`. When people sign in: `5-tanstack-start-fullstack`.

## Build on it

- **A case study, a language, a link, a section, a scene:** the recipes in [`AGENTS.md`](AGENTS.md) have the steps for each.
- **A kind of section that isn't there yet** begins with its schema, then its component, then its stress content in `/_specimen`.
- **Keep:** a check that fails is right until somebody shows why not. Make the page lighter before you raise a budget.

## How the starter is built

```
content/  ──validated by──▶ schema/ ──loaded by──▶ lib/
tokens/   ──pnpm tokens──▶  styles/*.css, motion/tokens.js
elements/ motion/ scenes/ engines/  ◀──used by──  src/ (the only Astro code)
```

- **Content** is Hungarian first and English second, stored as JSON and MDX in `content/`. Zod schemas check every file.
- **The runtime kit** is plain CSS and JavaScript: light-DOM custom elements (`site-*`), one animation ticker, and WebGL scenes named by creative intent, which run on engine adapters (OGL today). It works without Astro.
- **`src/`** is the only folder that knows Astro. Lint enforces that boundary. Leaving Astro means rewriting `src/` and `astro.config.ts`; the spec's section "Climbing the ladder without lock-in" covers moving to Astro with React islands or to Next.js.
- **Budgets and checks** fail the build: weight per template, translations, accessibility, CSP, screenshots and Lighthouse. A fixture suite proves that each check fails on broken input.

More detail is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), the decision records in [`docs/decisions/`](docs/decisions/), [`DESIGN.md`](DESIGN.md) and [`ANIMATION.md`](ANIMATION.md).
