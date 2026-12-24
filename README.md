<p align="center">
  <img src="docs/assets/banner.jpg" alt="The Paperweight home page: the word Paperweight set large over a vermilion paper sculpture seen through fluted glass." width="100%">
</p>

# Web templates

Ten starting points for the web, from one HTML file to a server full of agents. Each folder in [`templates/`](templates/) is complete on its own: copy it, give it to a coding agent, build the product. We improve the templates here, once, and every new project starts from the latest version.

**See them live:** [website-architecture-2027.vercel.app](https://website-architecture-2027.vercel.app) shows all ten and helps to choose one.

## Pick one

Ask from the top. The first yes decides.

| Question | Template | Status |
| --- | --- | --- |
| Agents that work on a server of their own, for a website, a terminal, a desktop app or each other? | [`8-agent-service`](templates/8-agent-service/README.md) | ready |
| A chat with a language model, with saved conversations and limits on its cost? | [`6-ai-chat`](templates/6-ai-chat/README.md) | ready |
| An assistant that uses tools, asks before it changes anything outside, and goes on after a crash? | [`7-ai-agents`](templates/7-ai-agents/README.md) | ready |
| Public pages plus a logged-in app with its own data? | [`5-tanstack-start-fullstack`](templates/5-tanstack-start-fullstack/README.md) | ready |
| The same, for a team or a host that works with Next.js? | [`5-nextjs-fullstack`](templates/5-nextjs-fullstack/README.md) | ready |
| An app behind a login, talking to an API that exists? | [`4-react-spa`](templates/4-react-spa/README.md) | ready |
| A website with a few parts that need React? | [`3-astro-react-islands`](templates/3-astro-react-islands/README.md) | ready |
| Many pages of the same kind, or several languages? | [`2-astro-vanilla`](templates/2-astro-vanilla/README.md) | ready |
| npm packages, TypeScript or heavy WebGL on a few pages? | [`1-vite-vanilla`](templates/1-vite-vanilla/README.md) | ready |
| None of these | [`0-single-html`](templates/0-single-html/README.md) | ready |

## Start a project

```bash
npx bun@1.5.0 install                            # once, in this repo; an older Bun can't read the lockfile
bun run new 2-astro-vanilla ~/Projects/my-site   # copies the template, starts a fresh git history
# --blank starts without the example, full-stack projects keep their accounts
# --english is --blank in one language, without the Hungarian pages
```

## What is where

| Path | What it is |
| --- | --- |
| [`templates/`](templates/) | The templates. Nothing in one folder needs another |
| [`templates.json`](templates.json) | The list: version, purpose and commands of each template |
| [`shared/`](shared/) | The files several templates carry: `DESIGN.md`, the CSS kit, tooling, hosting. Edit here, then `bun run sync` |
| [`scripts/`](scripts/) | `check`, `sync`, `gate` (what a push must pass) and `new` |
| [`wiki/`](wiki/README.md) | Research, decisions, sources and release notes, with dates and numbers |
| [`skills/web-templates`](skills/web-templates/SKILL.md) | The skill that picks a template, starts a project, and migrates an old one |
| [`docs/architecture-final.md`](docs/architecture-final.md) | The spec behind `2-astro-vanilla` and the ladder |
| [`docs/ai-architecture.md`](docs/ai-architecture.md) | Why the AI chat and agent templates are built this way, and what is not proven yet |
| [`docs/`](docs/), `bench/`, `context/` | Earlier drafts, research and benchmarks |
| [`AGENTS.md`](AGENTS.md) | Instructions for coding agents |

## Versions

A template has its own version in `templates.json` and a git tag, such as `2-astro-vanilla@1.2.0`. A push to `main` runs the full CI of every template it touches and is refused if anything fails.
