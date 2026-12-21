# AGENTS.md

This repository holds the plan and a working starter for static, agent-editable websites:

- **the spec:** `docs/architecture-final.md`;
- **the starter:** `code/`, a bilingual site under the fictional brand "Paperweight" that demonstrates, measures and tests the starter itself (decision 0011).

Read this file first. Then read `code/AGENTS.md` before touching code.

## Start here

**The idea, in five rules** (the spec explains each one):

1. **Visitors get plain HTML, CSS and JavaScript.** No client framework, no hydration. JavaScript loads per section and only where it earns its place. Heavy 3D loads near its section or on click, never before first paint.
2. **Content is files in git** (`code/content/`, JSON and MDX, Hungarian first, English second), validated by Zod schemas. Agents edit files; a person reviews and merges.
3. **Astro is a replaceable build step.** Only `code/src/` and `code/astro.config.ts` know about Astro. The kit (`styles/`, `elements/`, `motion/`, `scenes/`, `engines/`) is framework-free and runs without a build (`tests/boundary/standalone.html`).
4. **Climb the complexity ladder only when a named need forces it** (spec section 4). Going from HTML to Astro, to Astro with React islands, or to Next.js keeps content, schemas, tokens, CSS and the kit. The section "Climbing the ladder without lock-in" lists what each step costs.
5. **Checks, not promises.** Budgets, translations, boundaries, accessibility, CSP, screenshots and Lighthouse fail the build. Every check has a fixture that proves it fails. CI runs locally: `pnpm ci:local`, which the `pre-push` hook runs before `main`.

**Read in this order**, stopping when you know enough for the task:

| For | Read |
| --- | --- |
| Any change in `code/` | `code/AGENTS.md`: folders, commands, recipes, content and code rules |
| Why things are the way they are | `code/docs/ARCHITECTURE.md` (condensed), then the matching section of `docs/architecture-final.md` |
| Look, type, colour, layout | `code/DESIGN.md` and `code/tokens/` |
| Motion, scroll, arrival, scenes | `code/ANIMATION.md`, `code/docs/engine-contract.md`, the scene's `README.md` |
| A decision already taken | `code/docs/decisions/0001`–`0012` (for example 0007 hosting, 0010 local CI, 0011 the dogfood site, 0012 the Hungarian font subset) |
| Hosting and deploys | `code/lib/hosting.ts` (the policy) and decision record 0007 |
| Measurements | spec Appendix A, `docs/benchmarks/3d-scroll.md` |

**Driving the starter** (all commands run in `code/`, with Node 24 and pnpm 10):

- `pnpm dev` runs the local site.
- `pnpm check` takes seconds. Run it after every edit.
- `pnpm verify` runs the release gate, in about two minutes.
- `pnpm ci:local` runs the whole pipeline before `main`.
- After a deploy, run `pnpm smoke <origin>`.
- Never edit generated files: `styles/tokens.css`, `styles/fluid/`, `motion/tokens.js`, `public/_headers`, `public/_redirects`, `vercel.json`, `netlify.toml`, `wrangler.jsonc` and `deploy/`. Change their source (`tokens/`, `fluid.config.json`, `lib/hosting.ts`) and run `pnpm tokens` or `pnpm hosting`.

**Recommended user-level skills** for work this starter invites. The spec and `code/` win where a skill disagrees.

| Skill | Use it for |
| --- | --- |
| `fluid-design` | Sizing from a design frame: fluid type and space, one-screen heroes, `@supports` fallbacks. The starter's `fluid.config.json` and `fluid generate` / `fluid check` come from its CLI |
| `scroll-animation` | Pinned sections, scroll-driven CSS, view transitions, arrival. Keep light DOM, the one ticker, and Lenis off by default |
| `3d` | Models, GLB pipelines, Blender, scroll-linked 3D. Scenes follow `code/docs/engine-contract.md`, on OGL unless a decision record says otherwise |

<!-- project-context:begin -->
## Shared project context

This repository uses the `project-context` Agent Skill and `.agents/PROJECT_CONTEXT.jsonl` as append-only shared memory across coding-agent sessions and harnesses. (`.agent` is a symlink to `.agents`: the `ctx` tool always reads its settings from `.agent/project-context.json`.)

- Before meaningful work, use the `project-context` skill. A lifecycle adapter may already have injected a bounded startup packet; do not reread the full log by default.
- Before modifying a known subsystem/path, retrieve targeted context with `ctx context --scope <scope>` or `ctx context --path <path>`.
- After a coherent unit of durable work, append a rich observation covering what happened, why, decisions/alternatives, attempts that worked or failed, reusable learnings, verification, and current state.
- Durable reasoning can require a checkpoint even when Git state is unchanged; use the skill explicitly at a meaningful boundary or choose the `every-turn` checkpoint gate when strict capture is desired.
- Use `ctx handoff` when work is unfinished or another session needs explicit continuation state.
- Create reflections periodically so future agents can load durable state plus only the recent tail.
- Never manually rewrite historical JSONL entries. Corrections are new entries linked by supersession/resolution.
- Never store secrets, `.env` contents, credentials, full transcripts, or large raw command output in project context.
- If asked to install/check project-context lifecycle hooks, use the bundled skill installer. “This project/repo/here” means project scope; never silently install global hooks.
- Use `ctx due --json` when an adapter or agent needs the deterministic checkpoint decision; do not duplicate that policy in host-specific code.
- An orchestrated run (the `orchestrate` skill) records itself as one entry through `board memory` → `ctx append`; recall it with `ctx context --session <run-id>`.
<!-- project-context:end -->

## Agent skills in this repo

Installed project-level in `.agents/skills/` (Codex reads it directly; `.claude/skills/` symlinks to it). Versions are pinned in `skills-lock.json`; refresh with `npx skills update -p`. Skills run with full agent permissions, so review a diff before accepting an update.

| Area | Skills | Source |
| --- | --- | --- |
| Astro | `astro` | astrolicious/agent-skills `cb4839f`, **updated locally for Astro 7.5** (17 Dec 2026) from the docs MCP, upgrade guides and release posts; changes by release in `references/changes-since-v5.md` |
| GSAP | `gsap-core`, `gsap-scrolltrigger`, `gsap-timeline`, `gsap-plugins`, `gsap-performance`, `gsap-utils` | greensock/gsap-skills (official) |
| Lenis | `lenis` | darkroomengineering/lenis (official), commit `7a8fa4f`, installed by hand |
| Three.js | `threejs-fundamentals`, `threejs-shaders` | cloudai-x/threejs-skills (community) |
| Cloudflare | `cloudflare`, `wrangler`, `workers-best-practices`, `web-perf` | cloudflare/skills (official) |
| Browser testing | `playwright-cli` | microsoft/playwright-cli (official) |
| Quality | `accessibility`, `core-web-vitals`, `performance` | addyosmani/web-quality-skills |
| Build | `vite` | antfu/skills |

`astro` and `lenis` are not in `skills-lock.json`, so `npx skills update` won't overwrite them. `astro` is a local rewrite: refresh it by hand after an Astro minor release, using the docs MCP and the release post. `lenis`: the upstream SKILL.md frontmatter has an unquoted `: ` in its description and the skills CLI rejects it. The copy here is upstream byte-for-byte except that the description is quoted. To update it, re-download `skills/lenis/SKILL.md` from darkroomengineering/lenis and quote the description again.

Where a skill disagrees with `docs/architecture-final.md`, the spec wins (for example: no React, light DOM only, Lenis off by default, `WebGLRenderer` before WebGPU).

## MCP servers in this repo

- `astro-docs` (official Astro Docs MCP, `https://mcp.docs.astro.build/mcp`, tool `search_astro_docs`): configured in `.mcp.json` for Claude Code and in `.codex/config.toml` for Codex. Search it before writing Astro code or config; model knowledge of Astro lags behind.
