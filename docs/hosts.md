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
