---
title: Hosting and security
updated: 2026-12-22
review: 2027-06-22
---

# Hosting and security

**In short:** every template can go to Vercel, Cloudflare or your own server. The security headers are the same everywhere because one policy writes them.

| Host | Take it when | Watch out for |
| --- | --- | --- |
| Vercel | previews for every branch, no server work | price at high traffic |
| Cloudflare | much traffic, low cost | database connections on Workers, see [stacks](stacks.md) |
| Own server | data stays with you, fixed price, long jobs (S8) | updates, backups and monitoring are yours |

## Own server

- `deploy/harden.sh` allows keys only, opens three ports, and turns on updates (S9). So far only its syntax is tested.
- Containers run without root, with a read-only disk and no extra rights. The database has no route to the internet (measured).
- **A backup counts after a restore.** Our first version saved an empty database, because it ran before the tables existed. It now waits for the migration, and we deleted and restored the data to prove it (measured).

## In the browser

- Scripts run only from our own files. Inline scripts need a hash (static pages) or a code that changes with every page (server pages, S15).
- The server refuses calls from other sites, and hides internal errors.
- A page guard only hides things. The server function checks again, because anyone can call it.

## Packages

In May 2026 attackers published harmful versions of TanStack packages (S10). We pin exact versions, commit lockfiles, and wait three days (D7).
