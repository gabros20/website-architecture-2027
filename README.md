<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/cover-dark.png">
    <img src="docs/assets/cover-light.png" alt="Ten coloured columns, one for each template, from a single HTML file to an agent service. Over the four apps with a database lies a wall of bricks, one for each block, and a red brick on top says: yours." width="100%">
  </picture>
</p>

# Web templates

Ten starting points for the web, from one HTML file to a server full of agents, and blocks to put into them: booking, selling, forms, teams, jobs and more. You copy them, and from then on they are yours.

**What this is for.** The first version of a login, a booking or a payment is always the same work, and most of it goes wrong in the same places. We do that part once and do it well: tables, functions, pages, tests and a guide that says where it stops. You and your coding agent build the product on top of it. It is what shadcn/ui does for components, for whole features and their servers. [How the pieces fit together](docs/blocks.md).

**See them live:** [website-architecture-2027.vercel.app](https://website-architecture-2027.vercel.app) shows all ten and helps to choose one.

## Pick one

Ask from the top. The first yes decides. The number says how much comes with a template, and there are four branches, not one ladder: a website (0 to 3), an app (4 and 5), an app around a model (6 and 7), and a service that stands beside any of them (8). A shop with one AI feature stays a shop and takes a [block](docs/blocks.md).

| Question | Template | Status |
| --- | --- | --- |
| Agents that work on a server of their own, for a website, a terminal, a desktop app or each other? | [`8-agent-service`](templates/8-agent-service/README.md) | ready |
| An assistant that uses tools, asks before it changes anything outside, and goes on after a crash? | [`7-ai-agents`](templates/7-ai-agents/README.md) | ready |
| A chat with a language model, with saved conversations and limits on its cost? | [`6-ai-chat`](templates/6-ai-chat/README.md) | ready |
| Public pages plus a logged-in app with its own data? | [`5-tanstack-start-fullstack`](templates/5-tanstack-start-fullstack/README.md) | ready |
| The same, for a team or a host that works with Next.js? | [`5-nextjs-fullstack`](templates/5-nextjs-fullstack/README.md) | ready |
| An app behind a login, talking to an API that exists? | [`4-react-spa`](templates/4-react-spa/README.md) | ready |
| A website with a few parts that need React? | [`3-astro-react-islands`](templates/3-astro-react-islands/README.md) | ready |
| Many pages of the same kind, or several languages? | [`2-astro-vanilla`](templates/2-astro-vanilla/README.md) | ready |
| npm packages, TypeScript or heavy WebGL on a few pages? | [`1-vite-vanilla`](templates/1-vite-vanilla/README.md) | ready |
| None of these | [`0-single-html`](templates/0-single-html/README.md) | ready |

## Start a project

```bash
git clone --depth 1 https://github.com/gabros20/website-architecture-2027 web-templates && cd web-templates
npx bun@1.5.0 install                            # once. It brings the Bun we test with
bun run new 2-astro-vanilla ~/Projects/my-site   # copies the template into an empty git repository. Commit first thing
# --blank starts without the example, full-stack projects keep their accounts
# --english is --blank in one language, without the Hungarian pages
```

## Add a block

In a project made from `5-tanstack-start-fullstack`, `5-nextjs-fullstack`, `6-ai-chat` or `7-ai-agents`:

```bash
bun run add                    # lists the blocks
bun run add booking --dry-run  # shows every file it would touch
bun run add booking            # brings its pages, tables, settings, mails, words and tests, and the blocks it is made of
bun run check                  # passes before you change anything
```

26 blocks, 12 of them with finished pages: teams, staff, a second step at the login, bookings, payments, forms, uploads, notices, API keys, jobs that are tried again and more. They share one database transaction, one kind of owner and one place for jobs, so they work together without knowing each other. Each has a page with what is in it, where it stops and how to build on it. [All blocks](docs/blocks.md#the-blocks).

## What is where

| Path | What it is |
| --- | --- |
| [`templates/`](templates/) | The templates. Nothing in one folder needs another |
| [`templates.json`](templates.json) | The list: version, purpose and commands of each template |
| [`shared/`](shared/) | The files several templates carry: `DESIGN.md`, the CSS kit, tooling, hosting. Edit here, then `bun run sync` |
| [`scripts/`](scripts/) | `check`, `sync`, `gate` (what a push must pass), `new` and `cover` (the picture above) |
| [`site/`](site/AGENTS.md) | The index page of the demos |
| [`docs/blocks.md`](docs/blocks.md) | What this project is for, the rules that make the pieces fit, every block, and when a new one is finished |
| [`wiki/`](wiki/README.md) | Research, decisions, sources and release notes, with dates and numbers |
| [`skills/web-templates`](skills/web-templates/SKILL.md) | The skill that picks a template, starts a project, and migrates an old one |
| [`docs/hosts.md`](docs/hosts.md) | Where each template has really run, and how late a clock can be there |
| [`docs/architecture-final.md`](docs/architecture-final.md) | The spec behind `2-astro-vanilla` and the ladder |
| [`docs/ai-architecture.md`](docs/ai-architecture.md) | Why the AI chat and agent templates are built this way, and what is not proven yet |
| [`docs/`](docs/), `bench/`, `context/` | Earlier drafts, research and benchmarks |
| [`AGENTS.md`](AGENTS.md) | Instructions for coding agents |

## Versions

A template has its own version in `templates.json` and a git tag, such as `2-astro-vanilla@1.2.0`. A push to `main` runs the full CI of every template it touches and is refused if anything fails.

## License

[MIT](LICENSE). Use the templates and blocks for anything, also for paid work, and change what you like. The one condition is that our notice stays with the parts that came from here. `bun run new` puts it into `template.notice.txt`, so you have nothing to do, and what you add is yours under any terms.

Some parts belong to other people and keep their own license: the skills in `.agents/skills` (their sources are in [AGENTS.md](AGENTS.md#agent-skills-in-this-repo)), the fonts Inter and Fraunces (SIL Open Font License), and every npm package. `bun run licenses` lists what the packages ask for.
