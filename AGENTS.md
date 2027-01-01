# AGENTS.md

This repository is a collection of web templates, one per stepping stone from a single HTML file to a full-stack app and a server for agents, and of blocks to put into them. People and agents copy them and build on the copy; we keep improving the originals here.

**The mission: we make the first version once and make it well, and somebody else takes it further.** So whatever we build here has to work on its own, fit to the rest, say where it stops, and show how to go on. A small thing with a clear edge is worth more than a large one that does everything. [docs/blocks.md](docs/blocks.md) has the rules for that. Read it before you add or change a block.

## Find your way

| You want to | Go to |
| --- | --- |
| Choose or start a template | [README.md](README.md), then `bun run new <template> <folder>` |
| Change the index page of the demos | [site/AGENTS.md](site/AGENTS.md) |
| Change what a demo shows, or where it runs | [docs/demos.md](docs/demos.md) |
| Write or change words on a page, in English or Hungarian | [docs/voice.md](docs/voice.md) |
| Know how blocks fit together, change one or make a new one | [docs/blocks.md](docs/blocks.md), then `bun scripts/blocks.ts` and `bun run sync` |
| Change a template | its own `templates/<id>/AGENTS.md`. Read it before touching its code |
| Know what to do next | [docs/tasks.md](docs/tasks.md): the board. `bun run tasks` shows what can start, `bun run tasks move <number> <column>` moves a card |
| See what hangs together with what | `bun run map --open`: every part of a project, what it needs and who uses it, read from the code. `bun run map <part>` says the same in the terminal. Ask it before you change something that others use |
| Know whether something is good enough | [docs/foundation-audit.md](docs/foundation-audit.md): the standard, with a number for each check. `bun run audit` shows results and gaps from [docs/audits/foundation.md](docs/audits/foundation.md) |
| Know why something is this way, or record research | [wiki/README.md](wiki/README.md) |
| Pick a stack or migrate an existing project | [skills/web-templates/SKILL.md](skills/web-templates/SKILL.md) |
| Know why the ladder and `2-astro-vanilla` are built this way | [docs/architecture-final.md](docs/architecture-final.md) |
| Know who could come in where, and what to do after a secret was seen | [docs/doors.md](docs/doors.md): a new address needs a line there, `bun run check` wants it |
| Know where a template has really run | [docs/hosts.md](docs/hosts.md): runs, builds or never tried, with a date |
| Work on the AI chat and agent templates | [docs/ai-architecture.md](docs/ai-architecture.md): what is decided, what was left out, what is not proven yet |
| Add AI to a project that already exists | [docs/ai-in-existing-projects.md](docs/ai-in-existing-projects.md): the agent service beside it, and one small file as the door |
| Know how storage, mail, files and messages are composed, and when something becomes a service | [docs/building-blocks.md](docs/building-blocks.md): `bun run add`, forms, alarms for an agent and files with an owner are built |
| Add a contact form, uploads or video to a client site | [docs/forms-and-media.md](docs/forms-and-media.md): the form is built, also as one app for many static sites. Files with an owner are built too, pictures in several sizes and video are proposed |
| Add booking for meetings, tools, rooms or homes | [docs/booking.md](docs/booking.md): one core and what engines get wrong. `bun run add booking` is built, and `holds` for everything else that only one can have. Calendar connections are proposed |
| Sell a course, a subscription or credits, or hear when something breaks | [docs/selling.md](docs/selling.md): who may use what is an atom of its own, payment is one way to get it. `bun run add selling` is built, and `access`, `faults`, `watch`, `history` and `agreed` alone. Tried with a test account at Stripe |
| Decide whose something is: one person, a workspace, projects, many customers | [docs/ownership.md](docs/ownership.md): everything has an owner, a person or a workspace. Workspaces and projects are blocks. Agreed after three rounds with a second model, built in group 10b on the board |
| Do heavy work, run several services, search in documents, or know that all of it runs | [docs/services.md](docs/services.md): what runs where, what one result means, who notices when something stands still. Partly built |
| Work on agents that run without a web app, or on teams of them | [docs/agent-architecture.md](docs/agent-architecture.md): the folder, the nine addresses, the order of work |

## Rules

1. **Every template stands alone.** It must work after `cp -R`. No imports from other folders, no shared workspace, its own lockfile.
2. **Shared files live in `shared/`.** Templates own identical copies. Edit `shared/`, then `bun run sync`; the check fails on drift.
3. **Start on the lowest stone that covers the job.** Climb when a named need forces it, never because "we might need it".
4. **Checks, not promises.** A rule that matters is a check that fails. Run a template's `check` after every edit.
   This holds for documents too: every template and every block says where it stops, how to build on it and what to keep, and `bun run check` fails without it.
   **Every task goes past the standard:** find its checks with `bun run audit <card or area>`, test what the change does to its neighbours, and write the result into the report with its evidence. Code that exists is no proof.
5. **`main` gets only what was tested.** The pre-push hook runs `scripts/gate.ts`: the CI of each template the push touches. Never skip it with `--no-verify`. No tests run on GitHub, here or in a project made from a template: no workflow files. It needs Docker for a Postgres, on which it runs every race test, also those of the blocks. It also gives a database of the last release, with rows in it, today's migrations (`bun scripts/updates.ts`). It builds no images: after a change in `shared/deploy`, a Dockerfile or a lockfile, and before a release, run `bun run images`. Push with `bun run push`: it sends the exact commit that was tested, so you can keep committing meanwhile.
6. **Commit per milestone, tag per release** (`<template>@<version>`), so any step can be undone. A release raises the version in `templates.json` and gets an entry in [wiki/releases.md](wiki/releases.md) with numbers from `bun run measure`.
7. Repo scripts run on the pinned Bun (`npx bun@1.5.0 install`, then `node_modules/.bin/bun`; Bun 1.3 can't read the lockfile). `2-astro-vanilla` uses Node 24 and pnpm 10.
8. In `2-astro-vanilla`, never edit generated files: `styles/tokens.css`, `styles/fluid/`, `motion/tokens.js`, `public/_headers`, `public/_redirects`, `vercel.json`, `netlify.toml`, `wrangler.jsonc`, `deploy/`.

Where a skill disagrees with a template or the spec, the template and the spec win.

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
