# Website architecture 2027

The plan and a working starter for rebuilding a studio website as a static, agent-editable site. Content lives as files in git. Astro is only a replaceable build step. Each page sends plain HTML, CSS and JavaScript, with no framework runtime.

The repository holds two things:

- **The spec** ([`docs/architecture-final.md`](docs/architecture-final.md)): the decision, its reasons and the full build specification.
- **The starter** ([`code/`](code/)): the system in miniature, with fictional content under the brand "Paperweight". It is the proof that the spec works, and the base the real rebuild starts from.

> [!NOTE]
> Status: the spec is proposed and awaiting approval. Hosting is still an open decision ([ADR 0007](code/docs/decisions/0007-hosting.md)).

## Quick start

You need Node 24 and pnpm 10.

```bash
cd code
pnpm install
pnpm exec playwright install chromium   # once, for the browser tests
pnpm dev
```

Then open the address Astro prints. Two extra pages exist only in dev and in preview builds:

- `/_specimen`: every section type with stress content, in every theme.
- `/lab/shaders`: the shader lab.
- `/lab/benchmarks/3d-scroll`: the chair section against the same section in Next.js + React Three Fiber (numbers from `bench/3d-scroll`).

To build the preview version and serve it:

```bash
PUBLIC_PREVIEW=1 pnpm build    # preview build: includes drafts, /_specimen and the lab
pnpm preview                   # serves dist/ at http://127.0.0.1:4321
```

## Common commands

All commands run in `code/`. The full list is in [`code/AGENTS.md`](code/AGENTS.md).

| Command | What it does |
|---------|--------------|
| `pnpm dev` | Local dev server |
| `pnpm check` | Tokens, content lint and checks, ESLint, stylelint, guard, `astro check`, unit tests |
| `pnpm build` | Generates the tokens, then runs `astro build` into `dist/` |
| `pnpm test:site` | Tests the built `dist/`: HTML validation, budgets, fonts, Playwright, screenshots |
| `pnpm verify` | The release gate: `check --release`, one build, `test:site`, then the fixture suite |
| `pnpm budget` | Weight per template, compared with `budgets.json` |
| `pnpm work:new <id>` | A new case study draft in both languages |
| `pnpm media:push <file> --id <id> --alt-hu "…" --alt-en "…"` | Adds an image under an immutable key |
| `pnpm i18n:status` | Translation state across Hungarian and English |

## How the starter is built

```
content/  ──validated by──▶ schema/ ──loaded by──▶ lib/
tokens/   ──pnpm tokens──▶  styles/*.css, motion/tokens.js
elements/ motion/ scenes/ engines/  ◀──used by──  src/ (the only Astro code)
```

- **Content** is Hungarian first and English second, stored as JSON and MDX in `content/`. Zod schemas check every file.
- **The runtime kit** is plain CSS and JavaScript: light-DOM custom elements (`site-*`), one animation ticker, and WebGL scenes named by creative intent, which run on engine adapters (OGL today). It works without Astro.
- **`src/`** is the only folder that knows Astro. Lint enforces that boundary. Leaving Astro means rewriting `src/` and `astro.config.ts`.
- **Budgets and checks** fail the build: weight per template, translations, accessibility, screenshots. A fixture suite proves that each check fails on broken input.

More detail is in [`code/docs/ARCHITECTURE.md`](code/docs/ARCHITECTURE.md), the decision records in [`code/docs/decisions/`](code/docs/decisions/), [`code/DESIGN.md`](code/DESIGN.md) and [`code/ANIMATION.md`](code/ANIMATION.md).

## What's where

| Path | Contents |
|------|----------|
| [`docs/architecture-final.md`](docs/architecture-final.md) | **The spec.** It merges the two drafts below; Appendix C records the merge and Appendix D what building the starter changed. |
| `docs/architecture-by-opus.md`, `docs/architecture-by-astra.md` | The two source drafts, written in parallel by Claude Opus and Codex Astra |
| `docs/recommendation-by-*.md` | The two short recommendation reports |
| [`docs/recommendation-by-astra.html`](docs/recommendation-by-astra.html) | The Astra recommendation as a single HTML page with styles and fonts built in. Open it in any browser. |
| `docs/research/` | Research notes: motion orchestration, and [fluid sizing](docs/research/fluid-sizing.md) (sizing modes measured in three engines; harness in `code/tests/bench/sizing/`, `pnpm bench:sizing`) |
| `context/` | Exported session logs from the two research runs |
| [`code/`](code/) | The starter site |
| `AGENTS.md`, `CLAUDE.md` | Instructions for coding agents: shared project memory, installed skills, MCP servers |
| `.agents/skills/`, `skills-lock.json` | Agent skills used in this repo; versions are pinned in the lock file |

## Working with agents

The repo is set up for coding agents, both Claude Code and Codex:

- **Read first:** [`AGENTS.md`](AGENTS.md) at the root covers memory, skills and MCP servers. [`code/AGENTS.md`](code/AGENTS.md) covers code rules, folders and commands.
- **Where the spec and a skill disagree, the spec wins.** For example: no React, light DOM only, Lenis off by default.
- **Project memory:** work is recorded in `.agent/PROJECT_CONTEXT.jsonl` through the `project-context` skill.

_Last reviewed: 18 December 2026_
