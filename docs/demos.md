# Demo pages

**In short:** every template is its own demo. It says what it is, shows what it can do, and proves why this stack was picked. All ten use one look, one page order and one set of measurements. An index links them.

Status: 1 January 2027. All ten and the index are in English and Hungarian, each written on its own ([voice](voice.md)). Done: `0-single-html`, `1-vite-vanilla`, `2-astro-vanilla`, `3-astro-react-islands`, `4-react-spa`, `5-tanstack-start-fullstack`, `5-nextjs-fullstack`, `6-ai-chat`, `7-ai-agents`, `8-agent-service`. The last one has no pages, so its demo is a page of the index: `site/src/agent-service.html`. Agreed with the owner: names, one shared look, tell and show, benchmarks for every choice.

## The seven sections

Each answers one question a visitor has. The order is the same everywhere, so two demos can be compared side by side. In Hungarian: Mit tud? Miért pont ez? Hogyan működik? Hogyan nő tovább? or És ha kinövöd? Mennyire biztonságos? Neked való?

| # | Question | What is on the page |
| --- | --- | --- |
| 1 | **What is this?** | Name of the stack, one sentence, ten small columns that show where it stands and lead to the others, weight of this page as measured in your browser |
| 2 | **What can it do?** | The showcase. Live and usable, different in every template (below) |
| 3 | **Why this one?** | Against the obvious alternative, with our own benchmark, the date and a link to the raw result. Also says where the alternative wins |
| 4 | **How does it work?** | The path of one request or one build, the folder tree, and one real change followed from file to screen |
| 5 | **How does it grow?** or **What if you outgrow it?** | From sample data to live data, from your machine to production, and what an agent changes to reach the next step |
| 6 | **Is it safe?** | Each protection with the test that proves it |
| 7 | **Is it right for you?** | Use it when, not when, and the start command |

## The showcases

| Template | Tell | Show | Compared with |
| --- | --- | --- | --- |
| Single HTML file | One file does more than you think | An invitation editor: type, pick a colour, flip the card, print it. Works offline. The whole source is one click away | The same page made with React |
| Vite + vanilla TypeScript | Packages and types, still no framework | A booklet planner: choose the pages, see every sheet, turn the booklet, print it. Pages turn between addresses | The same planner made with React (`bench/vite-react`) |
| Astro + vanilla JS | Rich pages that stay light | Effects lab: shaders, a 3D object, a pinned scroll scene. Each has controls, its weight, and a live frame-time graph | The same pages made with Next.js |
| Astro + React islands | Pay for React only where you use it | A loan planner on a still page. A meter shows React arriving when the planner scrolls into view, and a switch marks the React parts | The same two pages made with Next.js |
| React app | Every click answers at once | Stock list: sign in, filter, issue, return. A switch makes the server fail, and the change undoes itself | Next.js, and other ways to fetch data |
| Full-stack TanStack | Accounts, data and pages in one project | Book a press by the day. A live race lets 50 people try for one day, and one gets it | The same app made with Next.js |
| Full-stack Next.js | The same, for a team that knows Next.js | The same app, with the path of a Server Action instead of a server function | The same app made with TanStack Start |
| AI chat | Your documents, your limits, any provider | A calculator: how long a conversation gets, and what it costs when every request begins with the same bytes. The chat behind the login is real, a script plays the model | A chat window made with `useChat` (`bench/ai-chat`) |
| AI agents | It asks first, and survives a crash | Pull the plug: choose when the server dies and see what each program does. Recorded from real code by a test | A loop inside the request, made with the AI SDK (`bench/agent-steps`) |
| Agent service | A server you can switch off | Twelve tasks on two servers: nothing happens, one loses power, or a new version arrives. Recorded from the built server | The whole app of `7-ai-agents`, by start and memory (`bench/agent-swarm`) |

## Smooth scrolling is measured, not claimed

The Effects page of `2-astro-vanilla` measures in two places. In the visitor's browser, a live graph shows the time of every frame, the slowest 1% and the late ones, also when they push an effect to 64 draws per frame. In our tests, a script scrolls through each moving section with the processor slowed four times and measures how long our code works on each frame. Over the limit in `budgets.json`, the build fails. The test does not judge the graphics chip: test browsers draw without one, so its frame times would say nothing about a real device.

## Benchmarks that decide the stack

A result can change a template. Each benchmark lives in `bench/`, runs with one command and stores its raw result.

| Question | Compared | Decides |
| --- | --- | --- |
| How should the browser talk to the server? | fetch + Zod, oRPC, tRPC, Effect RPC, server functions | `4-react-spa`, `5-tanstack-start-fullstack` |
| Is TanStack Query still needed? | With and without, same screens: weight, code, behaviour when the server fails | `4-react-spa` |
| TanStack Start or Next.js? | The same app twice: weight, server speed, build time, memory, code | `5-tanstack-start-fullstack` |
| Astro or Next.js for content? | The same pages twice (exists for one page) | `2-astro-vanilla` |
| Astro or Next.js for a site with a few React parts? | A page to read and a planner, same React files (done, `bench/nextjs-islands`) | `3-astro-react-islands` |
| Does a chat need `useChat`? | The same chat window twice, by weight (done, `bench/ai-chat`) | `6-ai-chat`, `7-ai-agents` |
| What does it cost to save every step? | Our engine and a plain loop, on Postgres 17 (done, `bench/agent-steps`) | `7-ai-agents` |
| What do agents cost without an app around them, and do tasks survive a dead server? | The service and the app of step 7, on Postgres 17 (done, `bench/agent-swarm`) | `8-agent-service` |
| Can an agent climb a step? | An agent moves a feature up one step: files kept, files changed, tests passed, tokens | all, and the `climb` skill |

Rules: same behaviour is proven by a test before anything is measured. Runs alternate. We publish medians, ranges, versions and the machine. We say when the alternative wins.

## From sample data to live data

Every template with data gets one place that decides where data comes from, and one setting that switches it.

| Environment | `4-react-spa` | both full-stack templates |
| --- | --- | --- |
| Your machine and tests | mock API in the project | Postgres inside the process, seeded |
| Preview | mock API inside the browser (`VITE_SAMPLE_DATA=true`) or a test server | a throwaway database branch |
| Production | your API | your Postgres |

The code that uses the data must not change between them. A test runs the same checks against both sources.

## The look

- Paperweight's paper colours, type, grid and logo, for all ten. One accent each: ink `#181715`, violet `#6838A8`, vermilion `#BC2408`, cobalt `#204ABE`, teal `#006761`, raspberry `#9C2363`, amber `#8A4B00`, moss `#3F6212`, umber `#6B3F14`, slate `#33566B`. All pass 4.5:1 on the paper colour.
- **The colour explains.** A template has one colour, and the same one on the index, in the cover of the README and on its own page. There it fills the first screen and the start command, and its soft version lies behind the two sections that weigh something: "Why this one?" and "Is it right for you?". Everything else stays paper.
- On the index a wall of bricks says how the pieces fit: the template at the bottom, blocks over it, and vermilion for what you build yourself. What a block brings along is read from `docs/blocks.md`. The examples stand in `RECIPES` in `site/scripts/page.ts`.
- The styles of all these pages are in `shared/explain.css`. `0-single-html` has them in its one file, and the page of `8-agent-service` takes them from there.
- A tick stands only where a test is named.
- Titles name the stack. The print studio is only sample content.
- Photos and 3D objects belong to the Astro demo. The others use drawings, type and a few photos within their weight limit.
- `bun run new <template> <folder> --blank` starts without the demo content. A full-stack project then has accounts, mail and an empty database schema. Lines that belong to the example end with `example`, `scripts/new.ts` takes them out, and the gate builds and tests every blank copy.
- What most products need next (a contact form, teams, a staff area, webhooks, jobs, uploads …) is not in the demo. `bun run add` puts it into a project, from `shared/fullstack/blocks/`.

## Order

1. Benchmarks for the two open questions: the link, and TanStack Start against Next.js. They can change the stack, so they come before the pages.
2. `0-single-html` and `5-tanstack-start-fullstack` demos, seen by the owner.
3. The effects lab in `2-astro-vanilla`: the Effects page (done).
4. `4-react-spa` (done), `3-astro-react-islands` (done), `1-vite-vanilla` (done).
5. The index (done, `site/`), deployments, and the climb benchmark.

## Where they run

Ten Vercel projects from this one repository. Each has its folder as Root Directory and builds only when something in that folder changed (`git diff --quiet "$VERCEL_GIT_PREVIOUS_SHA" HEAD -- . || exit 1`). A push to `main` updates them.

Vercel's free plan allows 100 deployments a day for all projects together, and a skipped one counts too. A push to `main` costs up to ten, so collect commits and push a finished milestone. Over the limit a project keeps its last version, and the next push after the reset brings it up to date. `bun run smoke` in `site/` then says whether the index is complete.

| Project | Folder | Settings |
| --- | --- | --- |
| `website-architecture-2027` | `site` | none |
| `web-templates-single-html` | `templates/0-single-html` | none |
| `web-templates-vite` | `templates/1-vite-vanilla` | `SITE_URL` |
| `web-templates-astro` | `templates/2-astro-vanilla` | none, the address is in `content/site.json` |
| `web-templates-astro-react` | `templates/3-astro-react-islands` | `SITE_URL`, `PUBLIC_SAMPLE_DATA=true` |
| `web-templates-react-app` | `templates/4-react-spa` | `SITE_URL`, `VITE_SAMPLE_DATA=true` |
| `web-templates-full-stack` | `templates/5-tanstack-start-fullstack` | `SITE_URL`, `BETTER_AUTH_SECRET`, `DATABASE_URL` from a Neon database (free plan, Frankfurt) |
| `web-templates-nextjs` | `templates/5-nextjs-fullstack` | the same three, with a Neon database of its own |
| `web-templates-ai-chat` | `templates/6-ai-chat` | the same three, with a Neon database of its own. No key of a model, so a script answers: `SCRIPT=on` |
| `web-templates-ai-agents` | `templates/7-ai-agents` | the same, and `CRON_SECRET` |

The addresses are `https://<project>.vercel.app`. The index forwards its short addresses there, see `site/package.json`.
