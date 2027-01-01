# Full stack with Next.js

Stone 5 of the [template collection](../../README.md), next to the TanStack Start version. Public pages, accounts and your own data in one project.

```bash
bun install
bunx playwright install chromium   # once, for the browser tests. Without it they use your Google Chrome
bun run dev                        # http://localhost:4406, with its own database. No Docker, no account
bun run add                        # features to put in: a contact form, jobs, teams, a staff area …
```

You need Node 24 beside Bun: Next.js runs on Node, here and on the server.

**Good for** a booking site, a member area, a SaaS, in a team or on a host that works with Next.js.
**Not for** an app on an API that already exists (`4-react-spa`), or a site without accounts (`2-astro-vanilla`, `3-astro-react-islands`).
**Every kilobyte counts?** `5-tanstack-start-fullstack` does the same with about 80 KB less JavaScript.

## What is inside

- Next.js with the App Router: pages read the database on the server, changes are Server Actions.
- Accounts with email and password (Better Auth): confirmed addresses, lost and changed passwords, deleting the account, and a limit on login tries.
- Postgres through Drizzle, with migrations. Development and tests use a Postgres inside the process.
- A catalogue, reservations that cannot be double-booked, and a personal list. <!-- example -->
- A new security code for the scripts of every page, a cross-site check, and no internal error in the browser.
- English and Hungarian (`/hu`), with `hreflang`, a sitemap in both and no extra package. `AGENTS.md` says how to add or remove one.
- Sitemap, share tags and a health check.
- The house design system in light and dark. Replace the brand in `DESIGN.md`.
- Unit, database and browser tests, accessibility checks, weight limits.

## Where it stops

- Accounts, pages and your own data are here. Teams, staff, payment, files and work in the background are not, until you add them.
- Everybody with an account may do the same, and anybody can open one until `SIGN_UP` says who may.
- A login has one factor, until you `bun run add second-step`. Better Auth has plugins for passkeys and for leaked passwords.
- Errors are in the log, and nobody is told.
- **Take another one when** nobody signs in: `2-astro-vanilla`. When talking with a model is what people come for: `6-ai-chat`. For one answer from a model stay here and `bun run add ai`.

## Build on it

- **Look for a block first.** `bun run add` lists them, each with its tests and with a page that says where it stops and how to go on: booking, selling, forms, teams, jobs and more. They share one database transaction, so they work together.
- **A feature of your own** is a folder in `src/features/` with the same file names as the others. `AGENTS.md` has the steps.
- **Another provider or library:** "Change a part" says what to touch and what stays.
- **Keep:** a query for one person asks for that person's id, in the query itself, and the database keeps the promises.

## Put it online

Copy `.env.example` and fill it in. Three settings are required, two more connect mail. Then Vercel, or your own server with Postgres, HTTPS and daily backups from one file ([deploy/VPS.md](deploy/VPS.md)).

`AGENTS.md` has the folder map, the rules and the commands.
