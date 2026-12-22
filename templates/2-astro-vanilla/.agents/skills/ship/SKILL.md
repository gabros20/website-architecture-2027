---
name: ship
description: Put this site online or update it, on Vercel, Cloudflare, Netlify or your own server, and check the result. Use for "deploy", "go live", "host this", or a failed deployment.
---

# Ship

1. `pnpm verify` must pass on a clean, committed tree.
2. All host settings come from `lib/hosting.ts`. Change it there and run `pnpm hosting`. Never edit `vercel.json`, `netlify.toml`, `wrangler.jsonc`, `public/_headers` or `deploy/` by hand.
3. Pick the host.

| Host | Command |
| --- | --- |
| Vercel | `vercel deploy`, look at it, then `vercel deploy --prod` |
| Cloudflare | `bunx cf deploy` (reads `wrangler.jsonc`) |
| Netlify | `netlify deploy --prod` |
| Your server | build, copy `dist/`, serve it with `deploy/Caddyfile` or `deploy/nginx.conf` |

4. Ask before the first production deploy, a domain change, or anything that costs money.
5. `pnpm smoke https://DOMAIN` checks the live site against the same policy: headers, caching, redirects, the 404 page.
6. Tag the release. To go back, deploy the previous tag.
