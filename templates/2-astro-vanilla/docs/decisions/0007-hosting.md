# 0007: Hosting

**Status.** Accepted (21 December 2026). Supersedes the open version of this record.

**Decision.** The site is static files, so hosting is a per-project choice, not an architecture decision. Four
targets are supported and generated from one policy; the starter's demo runs on Vercel.

| Target | When | Deploy | Config written by `pnpm hosting` |
| --- | --- | --- | --- |
| Vercel | The demo; teams already on Vercel; the most common default | Push to `main` (connected repository) or `vercel deploy --prebuilt` | `vercel.json` (names the build) and, at build time, `.vercel/output/config.json` (Build Output API routing) |
| Cloudflare Workers static assets | The studio site: media in R2 with EU jurisdiction, Stream, forms and analytics in one account | `cf deploy` (or `wrangler deploy`) uploading `dist/` | `wrangler.jsonc`, `public/_headers`, `public/_redirects` |
| Netlify | Teams already on Netlify | `netlify deploy --dir=dist --prod` | `netlify.toml`, `public/_headers`, `public/_redirects` |
| A VPS (nginx or Caddy) | Full control, own servers, no platform account | Copy `dist/` to `/srv/site/dist` (rsync) | `deploy/nginx.conf`, `deploy/Caddyfile` |

**The policy.** `lib/hosting.ts` holds what every host must do: the root redirect (302 to the default language),
the trailing-slash policy, a real 404 per language, security headers (HSTS, referrer, permissions, nosniff,
`frame-ancestors 'none'`), a year of immutable caching for hashed `/_astro/` files that are there and revalidation
for everything else, the Markdown content type, and compression. Languages and the default language come from
`content/site.json`.

**A file that is gone is never kept for a year.** A tab from before a deployment asks for such files. Vercel, Caddy and
nginx can tell a 404 from a file. The header file of Cloudflare and Netlify can't, so there it is a day, and after it
the browser uses its copy while it asks again. `pnpm smoke` checks this on any host. The page CSP stays a hashed `<meta>` tag per page (Astro).

**Proof.** `pnpm check` fails when a generated file differs from the policy (fixture `hosting-drift`).
`scripts/serve.ts` serves `dist/` by the same policy, with brotli, so local Lighthouse measures what a CDN
delivers. `pnpm smoke <origin>` checks any running deployment against the policy. On 21 December 2026 it passed
against the local server, nginx and Caddy (Docker, with the generated configs) and a Vercel preview.
Cloudflare and Netlify configs are generated from the same documented settings but have not had a live deploy
yet: run `pnpm smoke` after the first one.

**Why Vercel needs the Build Output API.** Vercel serves only the root `404.html` by itself, so `/en/missing/`
showed the Hungarian 404. Adding `routes` to `vercel.json` turned its `headers` and `redirects` off. The build
command therefore writes `.vercel/output/` (the tested `dist/` plus explicit routing: headers → redirects →
slash → files → 404 per language), and `vercel.json` only names that command. Vercel validates `vercel.json`
strictly: an unknown key (a `$comment` once) fails the production build, so a unit test keeps its keys to the schema's.

**Build once.** A connected repository makes Vercel or Netlify build again from the pushed commit. That build
uses the same lockfile, Node version and commands as the tested one; `pnpm smoke` after the deploy checks the
result. For a byte-identical release, deploy the tested `dist/` from the machine that ran `pnpm ci:local`
(`vercel deploy --prebuilt`, `netlify deploy --dir=dist`, `cf deploy`, rsync).

**Cost of changing host.** Point the deploy at another target and run `pnpm smoke` on it. Nothing in content,
pages or the kit changes.
