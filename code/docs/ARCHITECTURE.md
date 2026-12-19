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
- `/` redirects (302) to `/hu/`. Each language has its own `404.html`; the host serves the nearest one with a 404.
- Every page has a self-canonical URL, reciprocal `hreflang` alternates and `x-default` (Hungarian).
- A case study may opt out of a language; the switcher then goes to that language's work index.
- Generated alongside the HTML: a Markdown twin of every page (`/hu/kapcsolat.md`), `llms.txt`, per-language
  sitemaps with alternates, `robots.txt`.
- Missing translations fail the build. Stale translations (source changed after `i18n:lock`) warn on `dev` and
  fail releases.

## Loading tiers

| Tier | What | When |
| --- | --- | --- |
| Shell | HTML, the arrival gate (inline, first in `<head>`), layered CSS with the entrances, fonts (display font preloaded only where the first screen uses it) | Always |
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

CSS on every page ≤ 10. Scenes have their own cap after activation. Measured on the starter: home 29.9,
case study 29.6, work index 0.4, contact 0; ink-reveal 13.2 after activation. Lighthouse (simulated mobile,
median of 5): 100 on every template.

## Security

Astro writes a hashed Content Security Policy into each page (`security.csp`): no inline script or style
without a hash, no third-party origins. Hosting headers (`public/_headers`) add HSTS, framing and referrer
rules. The CSP test fails on any violation, including after a scene starts.

## Checks

`pnpm verify` runs everything: content lint, schemas and references, translations, lint boundaries, types, unit
tests, one build, HTML validation, output scan (drafts, source maps, editor code), budgets, font coverage,
Playwright (routes without JS, metadata, isolation, scenes, accessibility, CSP, kit boundary), screenshots,
and the fixture suite that proves each of those checks fails on broken input.

## Decision records

`docs/decisions/0001`–`0008`. A new record is required for a new engine, a client dependency over 10 KB brotli,
any client framework, a change to the Astro boundary, a budget increase, or a hosting change.
