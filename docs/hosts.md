# Where the templates run

We promise two places: **your own server with `deploy/compose.yml`, and Vercel** (D-4 in [tasks.md](tasks.md)). This page says what was really tried, so nobody finds out on the day of a launch. "Builds" means only that: the settings are there and the build passes.

| Host | Templates | How far | When | What nobody has tried |
| --- | --- | --- | --- | --- |
| Vercel | 0 to 7 | **Runs.** The demos are there, 5 to 7 with a database at Neon | December 2026 | Many visitors at once, a paid plan, going back to the release before |
| Vercel | 8 | Settings only: a function that answers and a daemon that works, both in beta there | December 2026 | Everything. The image ran in both roles as two containers on a laptop, 30 tasks in 3 seconds |
| Your own server | 0, 1, 3 to 8 | **Ran on a laptop** with Docker, Caddy, HTTPS and Postgres 17. The images are built before a release | December 2026 | A rented server with a domain, `harden.sh`, bringing the backup back after a loss |
| Your own server | 2 | A real nginx and a real Caddy ran with its settings | December 2026 | A rented server |
| Cloudflare Workers | 0 to 4 | Builds | December 2026 | A page behind its address |
| Netlify | 2 | Builds | December 2026 | A page behind its address |
| Coolify, Dokploy, Railway, Render, Fly.io | | Nothing | | Everything. A place that takes a container and has a Postgres should do for 5 to 8 |

When you run one somewhere new, add the row, with a date. A build isn't a run, and a run without visitors isn't one with them.

## On which computer you can build

| Computer | How far | When |
| --- | --- | --- |
| macOS on ARM | Everything, every day | January 2027 |
| Debian 13 on ARM, with Bun 1.3 on it at first | 4, 5 (TanStack) and 8: a new project, `check`, `build` and the tests. 8 wants a Chrome or Chromium for the tests of its two pages, and those alone didn't run | 1 January 2027 |
| Windows | Nobody has tried. WSL is a Linux | |

## How much one copy carries

One running copy and a Postgres 17 beside it, on a laptop (Apple M3 Pro), 1 January 2027. Every visitor asks again as soon as the answer is there, which no person does. `bun run load` measures it again.

| Template | 10 at once | 100 at once |
| --- | --- | --- |
| `5-tanstack-start-fullstack`, start page | 1,425 pages a second, 95% under 10 ms | 1,514 a second, 95% under 79 ms |
| `5-tanstack-start-fullstack`, account page of somebody signed in | 1,783, 95% under 7 ms | 1,845, 95% under 62 ms |
| `5-nextjs-fullstack`, start page | 331, 95% under 39 ms | 337, 95% under 361 ms |
| `5-nextjs-fullstack`, account page | 540, 95% under 23 ms | 593, 95% under 187 ms |

More visitors make it slower and never wrong: no request failed. A copy uses one core, so a second copy is the first thing to add. A small rented server has slower cores and shares them, so measure there before you promise a number.

`8-agent-service` with a model that answers at once: 200 tasks sent together were done in 1.9 seconds, 1,000 in 7.9, and none got lost. So our own work is about 8 milliseconds for each task. With a real model the model decides: a copy works on `AT_ONCE` tasks at a time, 20 unless you say more, and the others wait in Postgres.

## Which services really answered

The tests use programs of ours that answer like the real one, so they need no account and no money. That shows our side and not theirs. Here is who was really asked:

| What | The real one answered | Only a stand-in so far |
| --- | --- | --- |
| Models | Claude Sonnet 5.6 in 6, 7 and 8, GPT-6.2 Sol and GLM 5.4 over OpenRouter in 8 (24 to 28 December 2026). A local Gemma 4 used one tool | Every other model. A whole set of questions in Hungarian |
| A team and the factory | Claude Sonnet 5.6 on four hard tasks in a real project, in Docker, with the check of the project (25 December 2026) | A pull request at the real GitHub, and the GitHub App |
| The computer and flows | Claude Sonnet 5.6, each twice (27 December 2026) | A task where something goes wrong in between |
| Calls | Three to `gpt-realtime-2.1-mini`, with a sentence from a file (27 December 2026) | A person in a call, Hungarian, a phone number |
| Dictating and reading aloud | None | ElevenLabs, OpenAI, a server of your own |
| Chats | None | Telegram, Slack. Slack also as [emulate](https://github.com/vercel-labs/emulate) |
| Sandboxes | Our runner in ordinary Docker, before each release. Chromium in gVisor, without our runner | Our runner in gVisor, Kata, Vercel Sandbox, E2B |
| Mail | Resend into Gmail, and a booking in Gmail and Apple Mail (29 December 2026) | Mail that bounces |
| Payment | Stripe in a test account: card, subscription, codes, refund (30 December 2026) | Direct debit, a restricted key, real money |
| Files | None | S3, R2, MinIO and the others |
| Traces | None | Langfuse, Grafana |
| Programs that ask the assistant | The official packages for MCP and A2A, and the client of AG-UI | Claude, ChatGPT, an agent of another company |

## Who a visitor is

Login tries and forms are counted by the address of the visitor, which a host writes into `x-forwarded-for`. Vercel and our own Caddy write one address there. **A host that adds itself, as Railway, Render and Fly.io may, writes two, and then all visitors share one count:** one of them can keep the others from signing in. So on a new host look at this header of a real request first, and put the address of the host's own server into `TRUSTED_PROXIES`. It is a setting of 5 to 7.

## How late a clock can be

Work after the answer (the block `jobs`, schedules of 7, tasks of 8) needs somebody who looks. How often that is depends on the host:

| Host | Who looks | How late |
| --- | --- | --- |
| Your own server | The app itself | 5 seconds |
| Vercel, free plan | A schedule of theirs, once in 15 minutes at most | Up to 30 minutes: they start it at any time within the quarter |
| Vercel, Pro | The same, every minute if you like | A minute or two |
| A server that sleeps when nobody visits | Nobody | Until the next visit. Let something outside call `/api/jobs` |

Work that somebody is waiting for starts right after the answer on every host. The clock is for what is planned, what failed and what was cut off. Vercel's own rules: [schedules and cron jobs](https://vercel.com/docs/schedules/migrate-from-cron-jobs).
