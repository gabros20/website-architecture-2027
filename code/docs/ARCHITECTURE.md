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
  segment is translated (`/hu/letra/…`, `/en/ladder/…`). Pages link by route key (`page:contact`), never by URL.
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
| Shell | HTML, the arrival gate (inline, first in `<head>`), layered CSS with the entrances, fonts (the masthead font's `latin` file preloaded only where the first screen uses it; ő and ű from a 2 KB file, decision 0012) | Always |
| Page | Element scripts the page uses (`site-reveal`, GSAP for choreography) | On pages that use them |
| `visible` | A scene near the viewport | After its poster has painted, when idle once it nears the viewport; never while prerendering, never with reduced motion |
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

CSS on every page ≤ 10. Scenes have their own cap after activation. Measured on the starter's own site (21
December 2026): JavaScript before interaction 8.1 on home, 6.7 on the case study with a scene, 1.6 on the other
case studies, 1 on contact and 404; CSS 3.7 on every page, 11.4 per page at most; first image at most 50.3 KB
AVIF; the six scenes 13.8–15.2 after activation. Lighthouse (simulated mobile, median of 5, served with brotli
like a CDN): 100 in all four categories on every audited page; home LCP 1.58 s, CLS 0. The site prints these
numbers from `content/shared/facts.json`, which `pnpm test:site` compares with the build (decision 0011).

## Rules learned by measuring

Each of these failed a check in the starter once. The spec's Appendix D says where and why.

- **The largest paint is never invisible.** Whatever can be the LCP (a first-screen heading or image) is visible
  from its first frame: split words start at 0.25 opacity. Chrome records an invisible element only once it shows.
- **Start nothing optional before the largest paint.** Lighthouse's simulation counts every request started before
  it. A `visible` scene waits for its poster; the first image is eager, `fetchpriority="high"`, `decoding="sync"`.
- **One copy of a shared script per page.** Two components importing the same element make two scripts; put the
  import in a script-only component (`src/components/scripts/`).
- **Fonts:** three faces per family (`latin`, `latin-ext`, a 2 KB file for the source language's extra letters,
  `pnpm fonts:hu`), declared `latin` first because Astro sizes the fallback font from the first file, and the
  preload written from `fontData`.
- **Dim with the muted colour, never with opacity.** Opacity hides contrast failures from the token check.
- **Anything content can lengthen wraps,** with a gap; logos and icons in `fr` columns get a minimum width; test at
  320 px with the longest real navigation. Small targets are at least 24 × 24 px.
- **Measure warm and compressed.** The local server compresses on first request; the first run of a URL is slow.
- **Fixtures edit structure,** never a sentence of sample copy.
- **After any code change, re-check the printed numbers** (`pnpm build && node scripts/check-facts.ts --built`).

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

`docs/decisions/0001`–`0012`. A new record is required for a new engine, a client dependency over 10 KB brotli,
any client framework (it names each file, `island: <path>`, and page, `island-page: <path>`), a change to the
Astro boundary, or a budget increase.
