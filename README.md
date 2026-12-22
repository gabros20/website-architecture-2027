<p align="center">
  <img src="docs/assets/banner.jpg" alt="The Paperweight home page: the word Paperweight set large over a vermilion paper sculpture seen through fluted glass." width="100%">
</p>

# Web templates

Six starting points for the web, from one HTML file to a full-stack app. Each folder in [`templates/`](templates/) is complete on its own: copy it, give it to a coding agent, build the product. We improve the templates here, once, and every new project starts from the latest version.

## Pick one

Ask from the top. The first yes decides.

| Question | Template | Status |
| --- | --- | --- |
| Public pages plus a logged-in app with its own data? | [`5-fullstack`](templates/5-fullstack/README.md) | ready |
| An app behind a login, talking to an API that exists? | [`4-app`](templates/4-app/README.md) | ready |
| A website with a few parts that need React? | [`3-islands`](templates/3-islands/README.md) | ready |
| Many pages of the same kind, or several languages? | [`2-astro`](templates/2-astro/README.md) | ready |
| npm packages, TypeScript or heavy WebGL on a few pages? | [`1-vite`](templates/1-vite/README.md) | ready |
| None of these | [`0-html`](templates/0-html/README.md) | ready |

## Start a project

```bash
bun install                                   # once, in this repo
bun run new 2-astro ~/Projects/my-site        # copies the template, starts a fresh git history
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
| [`docs/architecture-final.md`](docs/architecture-final.md) | The spec behind `2-astro` and the ladder |
| [`docs/`](docs/), `bench/`, `context/` | Earlier drafts, research and benchmarks |
| [`AGENTS.md`](AGENTS.md) | Instructions for coding agents |

## Versions

A template has its own version in `templates.json` and a git tag, such as `2-astro@1.0.0`. A push to `main` runs the full CI of every template it touches and is refused if anything fails.
