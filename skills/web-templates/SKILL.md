---
name: web-templates
description: Pick, start, grow or migrate a web project with the ten ready templates in gabros20/website-architecture-2027 (one HTML file, Vite, Astro, Astro with React, React app, full-stack with TanStack Start or Next.js, AI chat, AI agents, headless agent service). Use when starting any website, landing page, report, prototype, dashboard, web app, SaaS, chat with a language model, RAG app, AI assistant, agent system, agent server, agent team or software factory; when asked which stack or framework to use; when a project has outgrown its stack or carries one it does not need; or when rebuilding an existing site on a new stack and switching the old one off.
---

# Web templates

Ten starting points, each complete with design system, tests, hosting and instructions for agents, and blocks to put into the full-stack and AI ones. They are first versions that are made to be built on. Your job is to pick the lowest one that covers the need, copy it, put in the blocks that fit, and take it further from there. The `README.md` of each says where it stops and how to go on.

## 1. Pick

Ask from the top. The first yes decides.

| Question | Template |
| --- | --- |
| Agents without pages: they work on a server for a website, a terminal, a desktop app or other agents, or many of them work as a team? | `8-agent-service` Bun and Postgres, HTTP, no accounts |
| An assistant that uses tools, asks before it acts, remembers, works on a schedule, sends out helpers or changes code? | `7-ai-agents` the chat below, plus a run engine in Postgres |
| A chat with a language model, over the person's own files, with limits on its cost? | `6-ai-chat` TanStack Start, Postgres with pgvector, any provider |
| Public pages plus accounts and its own data? | `5-tanstack-start-fullstack` TanStack Start, Postgres, Better Auth |
| The same, and the team knows Next.js or the host is made for it? | `5-nextjs-fullstack` Next.js, Postgres, Better Auth |
| An app behind a login, on an API that exists? | `4-react-spa` React, TanStack Router and Query |
| A website with a few parts that need React? | `3-astro-react-islands` Astro with React |
| Many pages of one kind, or several languages? | `2-astro-vanilla` Astro, no framework in the browser |
| npm packages, TypeScript, or heavy WebGL on a few pages? | `1-vite-vanilla` HTML, Vite |
| None of these: a report, prototype, tool, one page | `0-single-html` one file, no build |

- Say the pick and the reason in one sentence, then start. Ask only if two answers lead to different templates.
- Not reasons to go higher: animation, 3D, page transitions, a contact form, search, dark mode, "we might need it later".
- One question with one answer from a model, inside another product, is no reason for `6-ai-chat`: the `blocks` skill of the full-stack templates has it, it is called `ai`. A chat that only answers is no reason for `7-ai-agents`.
- **`7-ai-agents` or `8-agent-service`?** If people sign in and talk to it in the browser, 7. If programs talk to it, 8. 
- **AI for a project that already exists:** put `8-agent-service` beside it and open its door. A static site needs one setting and a button, a full-stack one the block `agents`. Read `docs/ai-in-existing-projects.md` in the repository first: often a search is enough.
- A website and an app can be two projects: `2-astro-vanilla` on the main address, `4-react-spa` or a full-stack one on `app.`.
- The user names another framework, or the project already has one that works: use that. Offer the design system and the checks from a template, not the stack.

## 2. Start

```bash
gh repo clone gabros20/website-architecture-2027 ~/.cache/web-templates -- --depth 1   # later: git -C ~/.cache/web-templates pull
cd ~/.cache/web-templates && npx bun@1.5.0 install
bun run new <template> <new folder> --blank   # without --blank the example comes along: the page that explains the template, and the print studio
bun run new <template> <new folder> --english # --blank in one language. The others start in English and Hungarian. Adding one later: see Languages in its AGENTS.md
```

If this repository is already on the machine, use that copy. Then, in the new folder:

1. Read its `AGENTS.md`. From here its rules win over this file.
2. Install, and run its `ci` once before changing anything. It must pass, so later failures are yours.
3. Brand it with its `brand` skill: values go into `DESIGN.md` and nowhere else.
4. Replace the sample content. Search for "Paperweight" until nothing is left.
5. **Look for a block before you write a feature.** Projects from 5, 6 and 7 have `bun run add`: 26 of them, 12 with finished pages.

   | For | Blocks |
   | --- | --- |
   | People | `teams`, `staff`, `profile`, `second-step` (six digits from an app), `keys` (API keys) |
   | Forms and files | `forms` (one app can take the forms of many static sites), `uploads`, `agreed` (proof of consent), `lists` |
   | Time and things | `booking`, `holds` (only one person can have it) |
   | Money | `selling` (once, monthly, credits, through Stripe), `access` (who may use what) |
   | AI | `ai` (answers inside another product), `agents` (the door to an `8-agent-service`) |
   | Messages and programs | `notices`, `smtp`, `webhooks`, `public-api` |
   | Operations | `jobs`, `limits`, `faults`, `watch`, `mend` (jobs that got stuck), `history`, `ops` (an agent looks at the alarm first) |

   - `bun run add` lists them, `--dry-run` shows what would change. `bun run blocks` compares your copies with the originals later. Each brings its tables, settings and tests, and the blocks it is made of.
   - Read "Where it stops" and "Build on it" in its block, add it, run `check`, commit. Then write the test for your own case and change the copy. What stands after "Keep" stays, or its test changes first.
   - Blocks take the database first, so several of them fit into one transaction. Build your own features the same way. `docs/blocks.md` in the repository has the rules.
6. Commit, then build the first real page or task, test first. An AI project answers from a script until a model has a key or an address in `.env`, so everything can be built and tested for free.

**Before it goes online:** a server of 5, 6 or 7 wants `SITE_URL` with https, and 6 and 7 want a model, or `SCRIPT=on` for a demo that only plays one. `SIGN_UP` decides who may make an account. Where there is a `staff` block, `bun run staff <email>` makes the first one. Every setting is in `.env.example`.

`template.json` records the template and version, so later improvements can be compared with it.

## 3. Grow or shrink

Every template except 8 has a `climb` skill for this. It has four branches: a website (0 to 3), an app (4 and 5, which grows by blocks), an app around a model (6 and 7, beside 5 and with the same accounts, database and blocks), and the service 8 beside any of them. In short: name the need that forces the move, create the next template beside the project, carry over `DESIGN.md`, class names, data, logic and browser tests, then move one page at a time.

## 4. Move an existing project here

Read [references/migrate.md](references/migrate.md) first. It covers recreating a site or app on a template, proving the new one is as good, and switching the old one off.

## Why it is built this way

The repository's `wiki/` has the comparisons, decisions and sources. Read `wiki/README.md` before arguing for another stack, and add what you learn there.
