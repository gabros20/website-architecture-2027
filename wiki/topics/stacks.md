---
title: Choosing a stack
updated: 2026-12-22
review: 2027-06-22
---

# Choosing a stack

**In short:** take the lowest stone that covers the job. The stone decides the cost, the brand of framework decides much less.

| Stone | JavaScript a visitor gets | Runs a server | Climb when |
| --- | --- | --- | --- |
| `0-single-html` | what you write | no | the file gets hard to work in, or you need a package |
| `1-vite-vanilla` | what you write | no | many pages of one kind, or a second language |
| `2-astro-vanilla` | what you write | no | a part has state that is hard to do by hand |
| `3-astro-react-islands` | 59 KB, only on pages with a React part | no | most of it is behind a login |
| `4-react-spa` | 109 KB | no, it uses an API | it needs its own accounts and data |
| `5-tanstack-start-fullstack` | 118 KB | yes | |

Weights are compressed and measured in our templates.

## Full-stack frameworks

| | TanStack Start | Next.js 16 |
| --- | --- | --- |
| List pages a second (reported, S5) | 637 | 220 |
| JavaScript in a small app (reported, S6) | 109 KB | 135 KB |
| Hosting | Bun, Node, Vercel, Cloudflare from one build | best on Vercel, elsewhere with extra work |
| Community | smaller, younger | largest |

Both comparisons come from one author each. Treat them as a direction, not a promise. We chose Start (D4).

## Parts worth knowing

- **Postgres in the process (PGlite).** Development and tests need no Docker, and use the same SQL and migrations as production. It handles one connection, so races must also be tested on a real server (measured, D5).
- **Better Auth** keeps accounts in your own database (S16). It counts login tries by the visitor's address, so the proxy in front must set that header itself.
- **Cloudflare Workers** may not share a database connection between requests. The full-stack template builds for Workers, but `getDb()` needs changing before it runs there.
