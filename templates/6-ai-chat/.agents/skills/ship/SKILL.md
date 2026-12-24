---
name: ship
description: Put this project online or update it, on Vercel, Cloudflare or your own server, and check the result. Use for "deploy", "go live", "host this", "set up the server", or a failed deployment.
---

# Ship

1. Commit, then push `main`. The push runs `bun run ci` on this computer first and stops when it fails. No remote yet? Run it yourself. GitHub runs no tests, so test a branch before you merge it there.
2. Pick the host.

| Host | Pick it when | Command |
| --- | --- | --- |
| Vercel | Previews per branch and no server work | `vercel deploy`, then `vercel deploy --prod` |
| Cloudflare | Lowest cost at high traffic, close to visitors | `bunx cf deploy` (reads `wrangler.jsonc`) |
| Your server | Data must stay with you, a fixed price, or long-running work | [deploy/VPS.md](../../../deploy/VPS.md) |

3. Ask before the first production deploy, a domain change, or anything that costs money.
4. Secrets go into the host's own settings, never into a file in git. `.env.example` lists the names.
5. Check the live address: `curl -sI https://DOMAIN` shows the security headers, the main task works on a phone-sized window, and a wrong address gives the 404 page.
6. Tag the release: `git tag v1.2.0 && git push --tags`. To go back, deploy the previous tag.

Headers and caching come from one policy. On static templates that is `scripts/hosting.ts`: change `config.hosting` in `package.json`, run `bun run hosting`. Never edit `vercel.json`, `wrangler.jsonc`, `_headers` or the `Caddyfile` by hand.
