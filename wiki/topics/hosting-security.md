---
title: Hosting and security
updated: 2026-12-23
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
- **Bind mounts break a remote deploy.** With `DOCKER_HOST=ssh://…` a path like `./Caddyfile` is looked for on the server, where it does not exist. The Caddyfile is in the image now, and backups are in a volume.
- **The Postgres image makes `POSTGRES_USER` an administrator.** The app gets a role of its own that owns one database and nothing else, and the administrator has no password (measured: `rolsuper` is false).
- **`ufw` does not see the ports of Docker.** To let in only Cloudflare, use the firewall of the provider.
- **Keep a file for a year only if it exists.** Our Caddyfile answered a missing script with the start page and "keep for a year". Now that is a 404 (measured).
- **Nothing limits a request by itself.** Four logins of 30 MB took the Next.js app from 125 to 412 MB. Caddy now stops at 200 KB (measured).

## In the browser

- Scripts run only from our own files. Inline scripts need a hash (static pages) or a code that changes with every page (server pages, S15).
- The server refuses calls from other sites, and hides internal errors.
- **Browsers drop tabs and line breaks from an address.** `/<tab>/evil.example` passed our check for `//evil.example` and led away from the site after a login (measured). The rule now refuses every space.
- **An error message can hold a login.** Drizzle writes the values of a query into it, and one of them is the token of the session. Everything the server logs is cleaned first (measured: four tokens before, none after).
- A page guard only hides things. The server function checks again, because anyone can call it.

## Packages

In May 2026 attackers published harmful versions of TanStack packages (S10). We pin exact versions, commit lockfiles, and wait three days (D7). The one action in the CI that is not from GitHub is fixed by its commit.
