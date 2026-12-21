<p align="center">
  <img src="docs/assets/banner.jpg" alt="The Paperweight starter's home page: the word Paperweight set large over a vermilion paper sculpture seen through fluted glass." width="100%">
</p>

# Website architecture 2027

The plan and a working starter for static, agent-editable websites. Content lives as files in git. Astro is only a replaceable build step. Each page sends plain HTML, CSS and JavaScript, with no framework runtime, and every budget, translation and accessibility rule is a check that fails the build.

**Live demo:** https://website-architecture-2027.vercel.app

The repository holds two things:

- **The spec** ([`docs/architecture-final.md`](docs/architecture-final.md)): the decision, its reasons and the full build specification, including the complexity ladder and how to climb it without lock-in.
- **The starter** ([`code/`](code/)): the system in miniature, with fictional content under the brand "Paperweight". It proves the spec works, and the real rebuild starts from it.

> [!NOTE]
> Status: the starter is complete and released. The demo runs on Vercel; Cloudflare, Netlify and a VPS (nginx or Caddy) are generated from the same hosting policy ([ADR 0007](code/docs/decisions/0007-hosting.md)). The studio rebuild itself awaits approval.

## Quick start

You need Node 24 and pnpm 10.

```bash
cd code
pnpm install                                            # also turns on the git hooks
pnpm exec playwright install chromium firefox webkit    # once, for the browser tests
pnpm dev
```

Then open the address Astro prints. A few pages exist only in dev and in preview builds:

- `/_specimen`: every section type with stress content, in every theme.
- `/lab/shaders`: the shader lab.
- `/lab/benchmarks/3d-scroll`: the chair section against the same section in Next.js + React Three Fiber (numbers from `bench/3d-scroll`).

To build the preview version and serve it the way a CDN would (brotli, the hosting headers, a 404 per language):

```bash
PUBLIC_PREVIEW=1 pnpm build    # preview build: includes drafts, /_specimen and the lab
pnpm preview                   # serves dist/ at http://127.0.0.1:4321
```

## What you get

| | Measured on the starter (simulated mobile, median of five Lighthouse runs) |
| --- | --- |
| JavaScript before first interaction | 8.1 KB on home, 6.7 KB on the rung with a scene, 1.6 KB on the other rungs, 1 KB on contact (budgets: 60, 60, 60, 10) |
| CSS | 3.7 KB on every page, 11.4 KB per page at most (budgets: 10 and 30) |
| Lighthouse | 100 performance, accessibility, best practices and SEO on the six audited pages; home LCP 1.58 s, CLS 0 |
| 3D | Six OGL scenes, 13.8–15.2 KB each once activated, none before its poster has painted; a scroll-turned GLB chair |
| Languages | Hungarian and English, with translated URLs, `hreflang`, Markdown twins and `llms.txt` |

## Common commands

All commands run in `code/`. The full list is in [`code/AGENTS.md`](code/AGENTS.md).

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

Details are in [ADR 0010](code/docs/decisions/0010-local-ci.md).

## Deploying

The output is static files. One policy ([`code/lib/hosting.ts`](code/lib/hosting.ts)) defines redirects, the trailing slash, a 404 per language, security headers, caching and compression. `pnpm hosting` writes each host's config from it:

| Host | Deploy | Config |
| --- | --- | --- |
| Vercel (the demo) | Push to `main` | `vercel.json`; the build writes `.vercel/output` |
| Cloudflare Workers | `cf deploy` | `wrangler.jsonc`, `public/_headers`, `public/_redirects` |
| Netlify | `netlify deploy --dir=dist --prod` | `netlify.toml`, `public/_headers`, `public/_redirects` |
| VPS | rsync `dist/` to `/srv/site/dist` | `deploy/nginx.conf` or `deploy/Caddyfile` |

After a deploy, `pnpm smoke https://your.domain` checks the result. Before the first real release, set `origin` in `code/content/site.json`: release mode rejects placeholders.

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

More detail is in [`code/docs/ARCHITECTURE.md`](code/docs/ARCHITECTURE.md), the decision records in [`code/docs/decisions/`](code/docs/decisions/), [`code/DESIGN.md`](code/DESIGN.md) and [`code/ANIMATION.md`](code/ANIMATION.md).

## What's where

| Path | Contents |
|------|----------|
| [`docs/architecture-final.md`](docs/architecture-final.md) | **The spec.** It merges the two drafts below; Appendix C records the merge and Appendix D what building the starter changed. |
| `docs/architecture-by-opus.md`, `docs/architecture-by-astra.md` | The two source drafts, written in parallel by Claude Opus and Codex Astra |
| `docs/recommendation-by-*.md` | The two short recommendation reports |
| [`docs/recommendation-by-astra.html`](docs/recommendation-by-astra.html) | The Astra recommendation as a single HTML page with styles and fonts built in. Open it in any browser. |
| [`docs/benchmarks/`](docs/benchmarks/3d-scroll.md) | The 3D scroll benchmark report: Astro + OGL against Next.js + React Three Fiber |
| `docs/research/` | Research notes: motion orchestration, and [fluid sizing](docs/research/fluid-sizing.md) (sizing modes measured in three engines; harness in `code/tests/bench/sizing/`, `pnpm bench:sizing`) |
| `bench/3d-scroll/` | The benchmark harness: the Next.js twin of the chair section and the measuring scripts |
| `context/` | Exported session logs from the two research runs |
| [`code/`](code/) | The starter site |
| `AGENTS.md`, `CLAUDE.md` | Instructions for coding agents: where to start, the philosophy, shared project memory, installed skills, MCP servers |
| `.agents/skills/`, `skills-lock.json` | Agent skills used in this repo; versions are pinned in the lock file |

## Working with agents

The repo is set up for coding agents, both Claude Code and Codex:

- **Read first:** [`AGENTS.md`](AGENTS.md) at the root covers the philosophy, the reading order, how to drive the starter, recommended skills, memory and MCP servers. [`code/AGENTS.md`](code/AGENTS.md) covers code rules, folders, commands and recipes.
- **Recommended skills:** `fluid-design` (sizing from a design frame), `scroll-animation` (scroll and page motion) and `3d` (models and scenes).
- **Where the spec and a skill disagree, the spec wins.** For example: no React, light DOM only, Lenis off by default.
- **Project memory:** work is recorded in `.agent/PROJECT_CONTEXT.jsonl` through the `project-context` skill.

_Last reviewed: 21 December 2026_
