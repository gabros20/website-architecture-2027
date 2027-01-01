# Self-hosting on a VPS

A small server from any provider, Debian 13 or Ubuntu 26.04. Two parts: lock the server once, then deploy with one command.

## 1. Lock the server

Copy `deploy/harden.sh` to the server and run it as root, with your public key:

```bash
scp deploy/harden.sh root@SERVER:
ssh root@SERVER 'bash harden.sh "ssh-ed25519 AAAA… you@laptop"'
```

It creates a `deploy` user, turns off passwords and root login, opens only SSH, 80 and 443, installs Docker and turns on automatic security updates. Keep the root session open until `ssh deploy@SERVER` works in a second window.

Tighter still, when you want it:

- **Hide SSH.** Install Tailscale, then `ufw delete allow OpenSSH && ufw allow in on tailscale0`.
- **Hide the server.** Put Cloudflare in front and allow 443 only from [its addresses](https://www.cloudflare.com/ips/), in the firewall of your provider. `ufw` can't do that: the ports of Docker go past it. An app with accounts needs those addresses in `deploy/Caddyfile` as well, it says where.

## 2. Deploy

Point the domain at the server, then from the project folder:

```bash
export DOCKER_HOST=ssh://deploy@SERVER
SITE_ADDRESS=example.com docker compose -f deploy/compose.yml up -d --build
```

A template with a database reads its secrets from `deploy/.env` too: the first lines of `deploy/compose.yml` list them.

Docker builds on the server and Caddy gets the certificate. The same command updates the site. To go back, check out the previous tag and run it again.

## 3. Afterwards

- `docker compose -f deploy/compose.yml logs -f` shows what is happening.
- With a server of its own behind Caddy, each request is a line: `… logs caddy --no-log-prefix | jq -r 'select(.duration > 1) | [.duration, .status, .request.uri, .uuid] | @tsv'` shows the slow ones. Beside an error the app writes the same `uuid`, so `… logs | grep <uuid>` finds both.
- Turn on the provider's snapshots.
- Point an uptime check at the domain.

## 4. When the server hangs

Docker starts a server again that ended, and leaves one alone that hangs: it only calls it `unhealthy`. So the health check of templates with a server, `deploy/healthy.mjs`, ends it after three times without any answer, which takes about two minutes. It needs `init: true` in `deploy/compose.yml`. While only the database is away the server stays up, because a restart wouldn't help.

**Nobody on this machine can tell you that the whole machine is gone.** Let a service somewhere else ask `https://<your domain>/api/health` every minute, and call you when nothing comes back.

## 5. When there is a database

`deploy/database.yml` brings Postgres, and `deploy/compose.yml` includes it. It has two users. The **owner** makes and changes tables, and only `migrate` and the backup know its password. The **app** reads and writes rows. A hole in the app can still read and delete what is in the tables, but it can't drop one, leave a trigger behind or run a program.

A managed database has one user for everything at first. Make the second one there with the same lines, under `roles:` in that file, and run `bun run db:migrate` with the address of the owner.

**A backup every day**, and each is put into an empty database before it counts. When none came back for 25 hours, `docker compose ps` says `unhealthy`. They lie on the same server, so fetch them from another machine, once a day:

```bash
docker compose -f deploy/compose.yml cp backup:/backups deploy/
```

Fetching is better than sending: whoever takes over the server can't delete what lies elsewhere. The top of `deploy/database.yml` says how to try one and how to put it back.

**After you put one back,** the app is as it was that day, and the world outside isn't:

- Deploy the version that is right for it, or the newest: that brings old tables up to date.
- Whoever deleted their account since then is back. Delete them again. Whoever was suspended since then is in again.
- Everybody's password and sessions are the ones of that day. When you restore because somebody broke in, delete all rows of `session`.
- Jobs that were waiting may have been done since. They don't run by themselves, and `/api/jobs` names them. Look before you start one.
- What was booked, lent or reserved since then is missing here, and its times look free. The guests still have their mails and their calendar entries, and you have yours: enter them again before you open the pages.
- What was paid since then is missing here and not at Stripe. The block `selling` asks for the events of the last days, older ones you look up yourself.

Prefer a dashboard? Coolify and Dokploy take a `compose.yml` too. We haven't tried this one there: they bring a proxy of their own, so its ports may be in the way.
