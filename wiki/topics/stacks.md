---
title: Choosing a stack
updated: 2026-12-23
review: 2027-06-22
---

# Choosing a stack

**In short:** take the lowest stone that covers the job. The stone decides the cost, the brand of framework decides much less.

| Stone | JavaScript a visitor gets | Runs a server | Climb when |
| --- | --- | --- | --- |
| `0-single-html` | what you write | no | the file gets hard to work in, or you need a package |
| `1-vite-vanilla` | what you write | no | many pages of one kind, or a lot to translate |
| `2-astro-vanilla` | what you write | no | a part has state that is hard to do by hand |
| `3-astro-react-islands` | 60 KB, only on pages with a React part | no | most of it is behind a login |
| `4-react-spa` | 99 KB | no, it uses an API | it needs its own accounts and data |
| `5-tanstack-start-fullstack` | 108 KB | yes | |

Weights are compressed and measured in our templates.

## Full-stack frameworks

| | TanStack Start | Next.js 16 |
| --- | --- | --- |
| List pages a second (reported, S5) | 637 | 220 |
| JavaScript in a small app (reported, S6) | 109 KB | 135 KB |
| JavaScript, our app built twice (measured) | 106 KB | 186 KB |
| Requests to open the list page (measured) | 12 | 29 |
| Hosting | Bun, Node, Vercel, Cloudflare from one build | best on Vercel, elsewhere with extra work |
| Community | smaller, younger | largest |

S5 and S6 come from one author each. Our own pair is `templates/5-tanstack-start-fullstack` and `templates/5-nextjs-fullstack`, compared by `bun compare.ts` in `bench/nextjs-fullstack`. Next.js loads the pages behind visible links in advance, which explains most of its extra requests. Its App Router runs a React of its own, not the one in `package.json`.

Speed is not settled. Two trial runs on a busy machine, on Postgres, gave Start at least three times as many answers a second, and Next.js was no faster on Node than on Bun. The runs varied too much to publish a number. We chose Start as the default (D4) and keep a Next.js template beside it (D19).

## Parts worth knowing

- **Postgres in the process (PGlite).** Development and tests need no Docker, and use the same SQL and migrations as production. It handles one connection, so races must also be tested on a real server (measured, D5).
- **Better Auth** keeps accounts in your own database (S16). It counts login tries by the visitor's address, so the proxy in front must set that header itself.
- **Cloudflare Workers** may not share a database connection between requests. The full-stack template builds for Workers, but `getDb()` needs changing before it runs there.
