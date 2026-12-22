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
- **Hide the server.** Put Cloudflare in front and allow 443 only from [its addresses](https://www.cloudflare.com/ips/).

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
- Turn on the provider's snapshots. If there is a database, back it up somewhere else as well.
- Point an uptime check at the domain.

Prefer a dashboard? Coolify and Dokploy both run this `compose.yml` as it is.
