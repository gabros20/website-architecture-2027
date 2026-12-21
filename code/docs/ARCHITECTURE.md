# Architecture

A condensed version of the full spec (`docs/architecture-final.md` in the planning repository). Where this file
and the code disagree, the checks decide; fix whichever is wrong.

## The idea

Static HTML per language, built once, tested as built, deployed as built. Content is files in git. Astro turns
content into pages and nothing else; every behaviour that runs in the browser is a small framework-free kit
(custom elements, one animation loop, scenes on engine adapters) that works without Astro. If Astro ever has to
go, `src/` and `astro.config.ts` are rewritten; content, schemas, lib, tokens, styles and the kit stay.

## Layers

```
content/  ──validated by──▶ schema/ ──loaded by──▶ lib/ (content, routes, refs, i18n, checks)
                                                     │
tokens/ ──scripts/tokens.ts──▶ styles/*.css, motion/tokens.js
        ──fluid generate───▶ styles/fluid/fluid.css (the sizes with $extensions.fluid)
                                                     ▼
elements/ motion/ scenes/ engines/   ◀──used by──  src/ (Astro: pages, layouts, components)
            (the kit, plain JS)                      │
                                                     ▼
                                                   dist/ ──tested by──▶ tests/e2e, budgets, scans
```

## Routing and languages

- `lib/routes.ts` builds one route map from content: `/<locale>/…/` with a trailing slash; the case-study
  segment is translated (`/hu/munkak/…`, `/en/work/…`). Pages link by route key (`page:contact`), never by URL.
- `/` redirects (302) to `/hu/`. Each language has its own `404.html`; every host serves the language's own with
  a 404 (`lib/hosting.ts`).
- Every page has a self-canonical URL, reciprocal `hreflang` alternates and `x-default` (Hungarian).
- A case study may opt out of a language; the switcher then goes to that language's work index.
- Generated alongside the HTML: a Markdown twin of every page (`/hu/kapcsolat.md`), `llms.txt`, per-language
  sitemaps with alternates, `robots.txt`.
- Missing translations fail the build. Stale translations (source changed after `i18n:lock`) warn on `dev` and
  fail releases.

## Loading tiers

| Tier | What | When |
| --- | --- | --- |
| Shell | HTML, the arrival gate (inline, first in `<head>`), layered CSS with the entrances, fonts (the masthead font's `latin` file preloaded only where the first screen uses it) | Always |
| Page | Element scripts the page uses (`site-reveal`, GSAP for choreography) | On pages that use them |
| `visible` | A scene near the viewport | When idle after it nears the viewport, never while prerendering, never with reduced motion |
| `interaction` | A scene behind a button | After the press |

The poster is always in the HTML. Scenes load only through `scenes/registry.js` (dynamic `import()`); the build
records which chunks are scene or engine code (`.astro/asset-classes.json`) and the asset-isolation test fails if
a page fetches one it shouldn't.

## Performance budgets (brotli KiB, `budgets.json`)

| Template | JS before interaction | CSS per page | First image |
| --- | --- | --- | --- |
| Home, case study | 60 | 30 | 150 (AVIF) |
| Other content pages | 25 | 30 | 150 |
| Contact, 404 | 10 | 30 | 150 |

CSS on every page ≤ 10. Scenes have their own cap after activation. Measured on the starter (21 December 2026):
JavaScript before interaction 5.6 on home, 4.2 on case studies, 1.7 on content pages, 1 on contact and 404;
CSS 3.6 on every page, 8.5 per page; first image at most 50.8 KB AVIF; Inter's `latin` file preloaded (47 KB) on
pages whose first screen uses it; the five scenes 13.7–15.5 after activation. Lighthouse (simulated mobile,
median of 5, served with brotli like a CDN): performance 99–100, and 100 in the other three categories, on
every template; home LCP 1.9 s.

## Security and hosting

Astro writes a hashed Content Security Policy into each page (`security.csp`): no inline script or style
without a hash, no third-party origins. The CSP test fails on any violation, including after a scene starts.

One hosting policy, `lib/hosting.ts`, adds the rest and is written into every host's config by `pnpm hosting`:

- the root redirect and the slash policy;
- a 404 per language;
- HSTS, referrer, permissions, nosniff and `frame-ancestors 'none'`;
- a year of immutable caching for `/_astro/`, revalidation for everything else;
- the Markdown type and compression.

The configs are `public/_headers` and `public/_redirects` (Cloudflare, Netlify), `netlify.toml`, `wrangler.jsonc`,
`vercel.json` (plus `.vercel/output` at build time), and `deploy/nginx.conf` and `deploy/Caddyfile` for a VPS.
`scripts/serve.ts` serves `dist/` by the same policy. `pnpm smoke <origin>` checks any deployment against it.
Decision record 0007.

## Checks

`pnpm verify` runs everything:

- content lint, schemas and references, translations, lint boundaries, hosting-config drift, types and unit tests;
- one build;
- HTML validation, the output scan (drafts, source maps, editor code, unapproved islands), budgets and font coverage;
- Playwright: routes without JS, metadata, isolation, scenes, accessibility, CSP and the kit boundary;
- screenshots;
- the fixture suite, which proves each of those checks fails on broken input.

`pnpm ci:local` adds Firefox and WebKit, Lighthouse CI and a manifest of the tested build. There is no hosted
CI: the `pre-push` hook runs `ci:local` before anything reaches `main` (decision record 0010).

## Decision records

`docs/decisions/0001`–`0010`. A new record is required for a new engine, a client dependency over 10 KB brotli,
any client framework (it names each file, `island: <path>`, and page, `island-page: <path>`), a change to the
Astro boundary, or a budget increase.
