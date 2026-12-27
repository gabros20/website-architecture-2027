# Studio website: architecture spec (final)

17 December 2026, updated 21 December 2026 · Tamas · Status: the starter is complete and released; the studio rebuild awaits approval. Tested by building the starter (see [Appendix D](#appendix-d-what-building-the-starter-changed)) · Supersedes `architecture-by-opus.md` and `architecture-by-astra.md`

This is the spec the starter in `templates/2-astro-vanilla/` is built from, and then the rebuild of a real studio site. It takes the Opus spec as its base (decision, complexity ladder, measured numbers, repository boundary, engine contract, enforcement) and folds in the parts of the Astra spec that were sharper: shared facts kept apart from translated prose, scenes named by creative intent, a stricter scene lifecycle, loading tiers including click-to-activate, per-template budgets, tests that prove each check fails when it should, build-once-ship-that-artifact, immutable media for rollback, and a vertical slice before migration. [Appendix C](#appendix-c-synthesis-notes) lists every change from the Opus base and the Astra ideas that were not adopted, with reasons. [Appendix D](#appendix-d-what-building-the-starter-changed) lists what building the starter in `templates/2-astro-vanilla/` corrected, with the measurements from the real templates.

**Contents**

1. [Recommendation](#recommendation)
2. [Why this architecture](#why-this-architecture)
3. [Goals, non-goals and principles](#goals-non-goals-and-principles)
4. [Choosing a setup: the complexity ladder](#choosing-a-setup-the-complexity-ladder)
5. [System overview](#system-overview)
6. [Content model, media and multilingual](#content-model-media-and-multilingual)
7. [Design system](#design-system)
8. [Runtime: elements, motion, scenes and engines](#runtime-elements-motion-scenes-and-engines)
9. [Performance and accessibility budgets](#performance-and-accessibility-budgets)
10. [Agent interface](#agent-interface)
11. [Human editing layer](#human-editing-layer)
12. [Build, CI/CD, environments and hosting](#build-cicd-environments-and-hosting)
13. [Enforcement rules and decision records](#enforcement-rules-and-decision-records)
14. [Test fixtures: proving the checks work](#test-fixtures-proving-the-checks-work)
15. [The starter (`templates/2-astro-vanilla/`)](#the-starter-code)
16. [Migration from Payload](#migration-from-payload)
17. [Risks and how we handle them](#risks-and-how-we-handle-them)
18. [Open decisions](#open-decisions)
19. [Appendix A: measurements and browser support](#appendix-a-measurements-and-browser-support)
20. [Appendix B: verified library notes](#appendix-b-verified-library-notes)
21. [Appendix C: synthesis notes](#appendix-c-synthesis-notes)
22. [Appendix D: what building the starter changed](#appendix-d-what-building-the-starter-changed)
23. [Sources](#sources)

## Recommendation

Build the new client site as a documented vanilla architecture, with Astro used only as a replaceable build step. Visitors get plain HTML, CSS and JavaScript. Content lives as Markdown and JSON files in git, coding agents edit it directly, and Payload, MongoDB Atlas and the CMS layer go away.

- **In the browser:** no framework, no React, no hydration. A page loads its HTML plus only the CSS and scripts it uses. Heavy 3D and animation runtimes load per section, never before first paint.
- **At build time:** Astro assembles languages, shared layouts, images and fonts into those HTML files. Only one folder depends on it, so it can be swapped out without touching content, design tokens, scenes or animation code.
- **For editing:** agents work in the repository through pull requests; colleagues who don't use git get a simple form editor that writes to the same files. A person reviews a preview and merges.
- **Before migrating:** a starter in `templates/2-astro-vanilla/` proves the whole system on a vertical slice (home, one case study, contact; Hungarian and English; one 3D scene) with every check green and every check shown to fail on broken input.

This is the single-.html-file idea made production-grade: visitors still receive plain .html, but it is generated from shared, reusable parts instead of copied by hand into every page and language.

## Why this architecture

Coding agents have made CMS and framework layers more expensive than the code they were meant to hide. Content an agent can search, edit and review as files is cheaper to change than content locked in a database behind an admin panel.

- **Cursor (December 2025):** Lee Robinson moved cursor.com off its headless CMS to code and Markdown in three days for $260.32 in tokens (344 agent requests), removing about 322,000 lines. The CMS's asset CDN had cost $56,848 since September.
- **Smaller teams follow:** Muratcan Koylan replaced WordPress with static HTML/JS and git-first publishing in about half a day.
- **The editing gap is closing:** git-backed editors such as Pages CMS give non-technical people forms over the same files, with every save becoming a commit.
- **The browser caught up:** CSS scroll-driven animations work in every major browser since 27 October 2026, and cross-document view transitions since 8 December 2026. Effects that needed JavaScript libraries now need CSS alone.

The fair counter-argument comes from Sanity, the CMS Cursor left: a team that drops its CMS rebuilds one anyway, spread across scripts and GitHub. Our answer is to make that structure deliberate and documented (typed schemas, shared text stored once, an architecture document), not to avoid it.

**The real cost is review, not typing.** An agent can edit 80 copies of a header as easily as one. A person still has to review 80 diffs, and nothing checks that the copies agree. With shared files, a navigation change is one template and one label per language; the build generates the pages and the checks verify the result. The decision turns on recurring review effort and on errors caught before publishing, not on how many files exist.

**Options compared**

| | Next.js + headless CMS (today) | Hand-written .html files | Vanilla architecture + Astro build step (recommended) |
| --- | --- | --- | --- |
| What visitors download | React runtime and page data on every page | Only that page's HTML, CSS and scripts | Only that page's HTML, CSS and scripts |
| Editing by agents | Code yes; content locked in the CMS database | Yes, but every change repeats across copies | Yes; content and code are files, one place per change |
| Review effort per shared change | One CMS entry, but no diff to review | One diff per copy | One diff; the build and checks cover every page |
| Two languages (HU/EN) | Framework routing; one CMS entry per language | Every page copied by hand per language | Pages built per language from one route map; a missing translation fails the build |
| Reusable parts (header, case-study layout, sections) | React components | Copy-paste or home-made include scripts | Components turned into plain HTML at build time |
| Images, fonts, SEO (hreflang, sitemaps), security headers | Built in | By hand or with our own scripts | Built in |
| Creative engines (GSAP, Three.js, Rive, Spline) | Work, inside React's lifecycle | Work; loading discipline by hand | Plain JavaScript, loaded per section only when it scrolls near or is activated |
| Running costs | CMS, database and app hosting | Static hosting | Static hosting plus media storage |
| Lock-in | High: CMS data model and framework | None, but we own every line of tooling | Low: one folder depends on Astro |
| Main risk | CMS and framework churn | Home-made build tooling nobody else knows | Astro ships major versions often; we pin it and upgrade once a year |

**Measured: the same page built three ways.** One case-study page (same text, CSS and menu button) was built as hand-written HTML, with Astro 7.5.2 and with Next.js 16.5.3 (React 19.3.1, static export), then tested with Lighthouse 13.9 on simulated mobile, median of three runs.

| Build | JavaScript downloaded | Total downloaded | Requests | Lighthouse performance | Total Blocking Time | Largest Contentful Paint |
| --- | --- | --- | --- | --- | --- | --- |
| Hand-written .html | 0 KB | 3.3 KB | 3 | 100 | 23 ms | 0.76 s |
| Astro (recommended build step) | 0 KB | 2.6 KB | 2 | 100 | 6 ms | 0.63 s |
| Next.js | 136 KB | 143 KB | 9 | 97 | 185 ms | 0.77 s |

On a page this small all three are fast. The difference is that Next.js ships framework JavaScript (114 KB brotli, 449 KB to parse) before any of our own code runs, on every page, while the Astro build is as light as the hand-written file and even inlines the small CSS and script to save requests. These are lab figures on a test page. The starter's real templates came out the same way: 0 KB of JavaScript on the contact page, 29.9 KB on the home page with GSAP and a 3D scene, and a Lighthouse median of 100 on every template (Appendix A).

**Where single .html files work and where they break.** They are the right tool for Claude artifacts, prototypes, pitch microsites and one-language landing pages, and we keep that mode: in this architecture such pages load the same shared kit (tokens, elements, scenes) without a build step. They stop scaling once a site has two languages, dozens of case studies and shared parts. With 30 case studies and 10 core pages in Hungarian and English, the site is 80 HTML files, each with its own copy of the header, navigation, footer, meta tags and language links; one navigation change becomes 80 edits and 80 diffs to review. A production site also needs image variants, Hungarian-safe font subsets, hreflang and sitemaps, a content security policy, per-section engine loading and checks for broken links and missing translations, which a single file does not do.

## Goals, non-goals and principles

The site ships plain HTML, CSS and JavaScript built from files in git; agents are the primary editors, humans can read and edit every file, and Astro is a build step that one folder depends on.

**Goals**

- Rebuild the studio site in Hungarian and English with no CMS or database; content is Markdown, MDX and JSON in the repository.
- Ship zero framework JavaScript. Each page loads only the CSS and scripts it uses.
- Support high-end motion and 3D (GSAP, Lenis, Three.js, OGL, Rive, Spline) behind one swappable scene and engine contract.
- Make every change an agent-editable file, reviewed as a pull request with a preview link.
- Keep the build tool replaceable: rewriting `src/` and the Astro config must be enough to leave Astro.
- Keep today's release flow: branch from `dev`, pull request into `dev`, staging, a person releases to `main`.
- Make every release restorable together with the media it referenced.

**Non-goals**

- No client UI framework (React, Svelte or Vue islands) without a decision record.
- No runtime CMS or content database.
- No custom MCP server that wraps our own files; agents use git and the CLI.
- No server rendering beyond small edge functions (forms, newsletter).
- No logged-in areas or web-app features.
- No client-side router in the base layout (see page transitions).

**Principles**

1. Platform first, library second, framework last.
2. Files are the source of truth. The site, the form editor and agents all read and write the same files.
3. One place per fact: shared facts, shared text, tokens and media metadata are stored once and referenced; only prose that differs per language is stored per language.
4. Thin compiler: only `src/` and the Astro config may use Astro. Logic that is not templating (routes, translation status, media resolution) is plain TypeScript in `lib/`.
5. HTML first: everything essential (landmarks, headings, text, links, language switch, contact details, calls to action) is in the built HTML and works with JavaScript and WebGL off.
6. Content names intent, code names libraries: content says which experience a page has (`ink-reveal`), never which engine renders it.
7. Rules are enforced by tooling and explained in docs (`ARCHITECTURE.md`, `DESIGN.md`, decision records), and every check has a fixture proving it fails on broken input.
8. Budgets are build failures, not guidelines.
9. Build once, test that output, ship that exact output.
10. Progressive enhancement: motion is an enhancement, and reduced-motion settings are respected, including when they change while the page is open.

## Choosing a setup: the complexity ladder

Start on the lowest rung that covers the job and climb only when a named need forces it. This website is rung 2, and the same kit (tokens, elements, motion, scenes, engines) serves rungs 0 to 3 for other studio projects. Each rung adds capability and a permanent cost: more code for people and agents to read, upgrade and get wrong.

**Which rung? Ask from the top; the first yes decides.**

1. Public pages plus a logged-in app with server-side data and changes? → rung 5
2. An app behind a login, where search engines don't matter? → rung 4
3. A few components with complex state, or real framework components to show? → rung 3
4. Several languages, or many pages of the same kind? → rung 2
5. npm packages, TypeScript, heavy WebGL, or a few pages that share parts? → rung 1
6. None of these → rung 0

| Rung | Setup | What it adds | Framework JavaScript sent | Use it when | In this repository |
| --- | --- | --- | --- | --- | --- |
| 0 | One .html file | Nothing; libraries from a CDN if needed | None | Prototype, report, one-page campaign in one language | `templates/0-single-html` |
| 1 | HTML + Vite | npm packages, TypeScript, bundling, hashed assets | None | npm packages, TypeScript, heavy WebGL, or a few pages sharing parts | `templates/1-vite-vanilla` |
| 2 | Vanilla + Astro | Content files, languages, shared layouts, images, fonts, SEO, per-page loading | None (0 KB measured) | Many pages of the same kind, several languages, content edited by others | `templates/2-astro-vanilla`, this site |
| 3 | Astro + framework islands | React, Svelte or Solid components, hydrated only where used | React + React DOM, 58 KB brotli, only on pages with islands | A component with complex state, or real framework components to show | `templates/3-astro-react-islands`. In `2-astro-vanilla`: allowed per page with a decision record; hydrate with `client:visible` or `client:idle` only; never in shared layouts |
| 4 | Framework app + Vite | Client routing and state for an app behind a login | The framework on every screen, plus the app | An app behind a login where search engines don't matter | `templates/4-react-spa`, on its own subdomain |
| 5 | Full-stack framework (Next.js, React Router, SvelteKit, Nuxt, TanStack Start; Go + templ + htmx when the logic already lives in Go) | Server rendering per request, auth, database, server-side changes | Framework and router on every page (Next.js: 114 KB brotli on our test page) | Public pages plus a logged-in app with server-side data | `templates/5-tanstack-start-fullstack` (TanStack Start: 118 KB brotli on its heaviest page) |

**Common jobs, from simplest to most complex**

| Job | Rung | Why |
| --- | --- | --- |
| Claude artifact, prototype, design-in-code study | 0 | One file fits in one agent context and is shared as is |
| Shareable HTML report or proposal | 0 | Self-contained, opens anywhere, prints to PDF |
| One-page campaign or event page, one language | 0 (1 with npm libraries) | Nothing is shared or repeated |
| Immersive one-off: WebGL product reveal, configurator page | 1 | Needs npm, TypeScript and bundling; little content |
| Small site of up to about five pages, one language, rarely edited | 1 | A few shared parts; copying them is still cheap |
| Studio or company website: many pages, languages, case studies, media | 2 | Content files, languages, layouts and image pipeline, with no framework JavaScript |
| Website with a few interactive parts: filterable portfolio, calculator, map | 2 | Custom elements handle these without a framework |
| UI/UX portfolio presenting real React components or app flows | 3 | The framework is what is being shown; load it only on those pages |
| Internal tool, dashboard or browser-based editor behind a login | 4 | App state and API data; search engines don't matter |
| Web application: accounts, database, checkout, public pages with live data | 5 | Server rendering, auth and changes on every request |
| App whose business logic already lives in Go | 5 (Go + templ + htmx) | One language end to end, server-rendered HTML |

- Climb only when a named need forces it, and record that need in a decision record. `scripts/guard.ts` allows framework islands only in the files (`island: <path>`) and on the pages (`island-page: <path>`) a decision record names.
- Not reasons to climb: animations and scroll effects, 3D and WebGL, page transitions, a contact or newsletter form, site search, carousels, tabs and modals, dark mode, or "we might need it later". CSS, custom elements, small libraries and edge functions cover these on every rung.
- Rungs combine: a product can run its marketing site on rung 2 and its app on rung 4 or 5 under the same domain.
- A CMS is a separate decision. It earns its place when many non-technical people edit daily, when content feeds several apps or channels, or when approvals and audit trails are required.

### Climbing the ladder without lock-in

Each step up keeps what the step below produced, so a choice can be revisited later at a known cost. The starter is built so the expensive parts of a move are named in advance and the cheap parts stay cheap.

**What every rung shares.** These are plain files with no framework in them, and they move unchanged:

- content (`content/`, JSON and MDX);
- its schemas (`schema/`, Zod) and the route, i18n and reference logic (`lib/`, plain TypeScript);
- tokens (`tokens/` → CSS custom properties);
- layered CSS (`styles/`);
- the light-DOM elements (`elements/`, `site-*`), the motion ticker (`motion/`), and scenes on engine adapters (`scenes/`, `engines/`, the mount/dispose contract in `docs/engine-contract.md`).

`tests/boundary/standalone.html` proves the kit runs with no build at all.

| Step | What changes | What stays | The expensive part | Kept cheap now by |
| --- | --- | --- | --- | --- |
| Static HTML (rung 0–1) → Astro with the vanilla kit (rung 2) | Repeated markup becomes layouts and section components; copy moves into language files; routes, images and fonts come from the build | Tokens, CSS, element markup, motion, scenes | Modelling content and translations; extracting templates from pages | Rung 0 pages already load `tokens.css`, `elements/` and `scenes/` through an import map, so they use the same kit |
| Astro + vanilla → Astro + framework islands (rung 3) | `@astrojs/react` (or Svelte, Solid) and the named components, hydrated with `client:visible` or `client:idle`; React + React DOM (58 KB brotli) only on those pages | Shared layouts, navigation, motion and scenes stay vanilla; islands talk to elements through attributes and DOM events | Hydration cost and two owners of state on one page | The guard allows `client:*` only in files a decision record names (`island:`) and hydrated islands only on pages it names (`island-page:`); fixtures `framework-island` and `island-page` |
| Astro → Next.js with the vanilla kit | `src/` and `astro.config.ts` are rewritten as App Router pages, using `generateStaticParams` from `lib/routes.ts`, the same JSON and MDX, and `site-*` elements registered from one client entry | Everything outside `src/`, including the scene and element contracts | Next.js ships its React runtime and router on every page (about 115 KB brotli on our test page); Astro's CSP hashing, image pipeline and font subsetting need replacements | Only `src/` imports Astro (lint); the starter's chair section already runs unchanged in a Next.js app (`bench/3d-scroll/next`) |
| Astro → Next.js with React | As above, then interactive parts become client components; scenes are mounted from a ref in an effect and disposed in its cleanup through the same contract | Content, schemas, lib, tokens, CSS, scenes | Rewriting arrival and page transitions for client-side navigation; each DOM subtree gets exactly one owner (React or an element, never both) | The scene contract already takes an abort signal and is idempotent on dispose, which is what React's effect cleanup needs |

**Stepping down** works the same way in reverse: a Next.js or React page that turns out not to need React keeps its content and kit and drops the framework layer.

**Not portable, by design.** These are tied to the build and must be redone on a move:

- `.astro` components and their scoped `<style>` blocks (shared component styles belong in `styles/`);
- Astro's `astro:assets` image calls (behind `src/lib/images.ts`);
- the font API;
- CSP hashing (`security.csp`).

Before a planned move, port one bilingual page and one scene to the target. Compare URLs, HTML semantics, screenshots and requests against the current build. `bench/3d-scroll` is a working example of that comparison.

## System overview

Everything editable lives as files in one repository; one build turns them into static pages per language, the local CI gate tests that output before it reaches `main`, and only `src/` knows about Astro.

```mermaid
flowchart TB
  subgraph editors["Who edits"]
    A["Coding agents<br/>git + pnpm CLI"]
    F["Form editor<br/>Pages CMS, self-hosted"]
    P["Designers and developers<br/>editor, local preview"]
  end
  subgraph repo["Repository: the single source of truth"]
    direction LR
    C["Sources<br/>content/ facts + prose per language<br/>schema/ Zod · tokens/ DTCG<br/>media.json manifest"]
    L["lib/: plain TypeScript<br/>routes · i18n status · media · refs<br/>no Astro, unit-tested"]
    K["Runtime kit, no framework<br/>styles/ layered CSS · elements/ custom elements<br/>motion/ one ticker · scenes/ by intent · engines/ adapters"]
    S["src/: the only Astro code<br/>pages per language · layouts · section templates<br/>replaceable by rewriting this folder"]
  end
  CI["Local CI gate before main (pnpm ci:local, pre-push hook): build once, test that output<br/>schemas · translations · budgets · asset isolation · accessibility · links · screenshots · Lighthouse<br/>a person reviews and merges"]
  O["Output: static HTML, CSS and JS per page and language<br/>scenes load near their section or on click, never before first paint"]
  D["Delivery: static hosting from one policy (Cloudflare, Vercel, Netlify or a VPS)<br/>immutable media in R2 (EU) · video streaming · edge functions for forms"]
  A --> repo
  F --> repo
  P --> repo
  C --> L
  L --> S
  K --> S
  repo --> CI --> O --> D
```

If the diagram does not render, read it top to bottom: editors change files in the repository; `lib/` turns content into routes and checks without Astro; Astro in `src/` renders templates using the kit; every change bound for `main` is built once and that output is checked on the developer's machine; the output is static files per page and language; hosting serves them, by one generated policy, with media and two small edge functions.

**Repository layout**

```
content/                 everything editors touch (agents, people, Pages CMS)
  site.json              locales, default locale, origin, trailing-slash policy, localized section segments, required pages
  works/<id>/            one folder per case study; the folder name is the translation key
    meta.json            shared facts: year, client, services, cover, scene, theme, featured, order, status, sourceLocale, locales
    hu.mdx, en.mdx       localized prose: slug, title, summary, seo, alt overrides, sourceHash, body
  journal/<id>/          same pattern: meta.json + hu.md, en.md
  pages/<key>/           one folder per page key (home, contact, about, ...)
    hu.json, en.json     page compositions: sections[] in order, localized text
  shared/*.json          services, clients, team, CTAs, legal, nav, footer: stored once, {hu, en} fields
  i18n/hu.json, en.json  interface strings, identical key sets
  media.json             media manifest (ids, immutable keys, sizes, focal point, alt per language)
schema/                  Zod schemas in plain TypeScript, importable without Astro
lib/                     plain TypeScript, no Astro: content.ts (loader), routes.ts, refs.ts, i18n.ts, media.ts, checks.ts,
                         typography.ts, markdown.ts (twins), speculation.ts (unit-tested)
tokens/                  *.tokens.json (DTCG 2025.10) → scripts/tokens.ts generates styles/tokens.css, styles/themes.css, motion/tokens.js; fluid-design generates the fluid sizes into styles/fluid/
styles/                  index.css (@layer order, declared once), reset, base, layout, utilities, overrides; tokens/themes generated
elements/                light-DOM custom elements, one .js file (+ .css) each, attribute APIs
motion/                  ticker.js (the one loop), reduced.js, lenis.js (off by default), tokens.js (generated)
scenes/                  creative experiences by intent id: contract.d.ts, registry.js + one folder per scene (index.js, scene.json, README.md)
engines/                 library adapters: ogl/ today; three/, rive/, spline/ when needed (renderer setup, DPR, context loss, dispose)
                         elements/, motion/, scenes/ and engines/ are plain JavaScript with JSDoc types (// @ts-check), so they
                         run from source without a build; astro check still type-checks them
src/                     the ONLY Astro-aware folder
  pages/                 [...path].astro from lib/routes.ts; [locale]/404.astro; [specimen].astro (dev and preview only);
                         endpoints: [...path].md.ts (Markdown twins), llms.txt.ts, sitemap-[locale].xml.ts, robots.txt.ts
  layouts/               Base.astro, CaseStudy.astro
  components/            *.astro sections; each imports its own element and CSS; mdx/ holds the allow-listed components
  content.config.ts      the MDX case-study collection pointing at content/ and schema/ (JSON content is read by lib/content.ts)
scripts/                 CLI in TypeScript, run directly by Node 24 (check, guard, budget, media, i18n, tokens, fonts, fixtures, serve)
tests/                   unit (lib/), fixtures/cases.ts (broken copies that must fail), e2e (Playwright on dist/), shots/, boundary/standalone.html
public/                  favicon, _redirects, _headers (robots.txt, llms.txt and sitemaps are generated from the route map)
docs/                    ARCHITECTURE.md, decisions/NNNN-*.md, engine-contract.md
AGENTS.md                short rules for agents, links to the docs
DESIGN.md                art direction for agents and people: composition, copy lengths, crops, motion principles
```

**The Astro boundary**

- Only `src/`, `astro.config.ts` and `src/content.config.ts` may import `astro:*`, `astro/*` or `.astro` files. A lint rule (`no-restricted-imports` with folder overrides) fails the build anywhere else.
- `schema/` imports `zod` directly, never `astro:content` or `astro/zod`, and pins the same Zod major version that Astro uses. References between items are plain id strings checked by `lib/refs.ts`, not Astro's `reference()` helper, so validation also runs without Astro.
- `content/`, `schema/`, `lib/`, `tokens/`, `styles/`, `elements/`, `motion/`, `scenes/` and `engines/` must work without Astro. A build-free microsite can import the runtime kit directly through an import map.
- `.astro` files hold markup and data mapping only. Behaviour lives in `elements/` and `scenes/`, styling decisions in tokens.
- **What leaving Astro costs, honestly:** rewriting `src/` (layouts, section templates, page routes from `lib/routes.ts`), the collection loader, the image pipeline wiring (media manifest → responsive variants) and the MDX component bindings. Content, schemas, route logic, tokens, CSS, elements, scenes, media and tests carry over unchanged.
- **Proof:** `tests/boundary/standalone.html` mounts the tokens, two elements and one scene through an import map, with no Astro build, and runs in CI. If it breaks, the boundary has leaked. Import maps do not read a package's `exports` field, so every bare subpath the kit uses is listed with its file (`"gsap/SplitText": "/node_modules/gsap/SplitText.js"`); bundlers resolve these for the built site.
- This is why the kit is JavaScript, not TypeScript: a browser runs it from source only if no compile step stands in between. JSDoc types plus `checkJs` keep it type-checked.

## Content model, media and multilingual

Shared facts are stored once per item; only prose that differs per language is stored per language; every item is validated by a Zod schema at build time.

**Collections**

| Collection | Location | Format | Languages | Key fields |
| --- | --- | --- | --- | --- |
| Site settings | `content/site.json` | JSON | both in one file | `origin`, `locales`, `defaultLocale`, `sourceLocale`, `localeNames`, `share` (media id for shared links), `segments` (`work` → `{hu: "munkak", en: "work"}`), `requiredPages`, `templates` (route key → budget template) |
| Case studies: facts | `content/works/<id>/meta.json` | JSON | shared | `year`, `client` (id), `services` (ids), `cover` (media id), `scene` (scene id, optional), `theme`, `featured`, `order`, `status`, `sourceLocale`, `locales` (optional opt-out) |
| Case studies: prose | `content/works/<id>/{hu,en}.mdx` | MDX | one file per language | `slug`, `title`, `summary`, `seo`, `altOverrides`, `sourceHash`, body |
| Journal posts | `content/journal/<id>/` | `meta.json` + Markdown per language | same pattern | same pattern as case studies |
| Pages | `content/pages/<key>/{hu,en}.json` | JSON | one file per language | `title`, `seo`, `sections[]` (`id`, `type`, props, in order) |
| Shared items | `content/shared/` | JSON | both in one file (`{hu, en}` fields) | services, clients, team, CTAs, legal text; each has an `id` |
| Navigation and footer | `content/shared/nav.json`, `footer.json` | JSON | both in one file | route keys, never URLs |
| Interface strings | `content/i18n/{hu,en}.json` | JSON | one file per language | identical key sets, checked in CI |
| Media manifest | `content/media.json` | JSON | alt text per language | `id`, `key` (immutable storage path), `kind`, `width`, `height`, `focal`, `alt {hu, en}`, `credit`, `streamId` (a placeholder field only if placeholders are adopted; see Media) |

**Rules**

- The folder name is the item id and translation key; language twins are found by folder, not by a field that can drift.
- Facts that are the same in every language (year, client, services, cover, scene, theme, order) live only in `meta.json`. A localized file never repeats them.
- Shared text is stored once and referenced by `id`. A page never copies a service description or a CTA.
- Pages are compositions: `sections[]` lists section components by `type` with their props. Adding a section type means a schema entry, an `.astro` component, a case in the section renderer, an entry on the specimen page and a line in `AGENTS.md`.
- **The work index is a required page** (`content/pages/work/`), and its slug must equal `segments.work` in each language. The language switcher needs it as the target for case studies that opt out of a language, so the check enforces it.
- **Structure parity:** the language files of a page must list the same section `id`s and `type`s in the same order as the source-language file. CI fails on drift, naming the translation that drifted, unless the page sets `"parity": false` with a reason.
- Slugs: lowercase, `a-z0-9-` only; no slashes, dots or empty segments. Duplicates are checked per locale after normalizing case and trailing slash. Renaming a title never changes its slug; changing a slug requires a redirect entry.
- **MDX** is allowed only in case-study and journal bodies, with a short allow-list of embeddable components (`Gallery`, `MediaPair`, `Video`, `Scene`, `Quote`). MDX runs code at build time, so the allow-list is enforced, not just documented: the content lint (`scripts/lint-content.ts`) fails on `import`/`export` statements, JavaScript expressions, unknown components, raw `<script>`, inline event handlers, spread or non-literal attributes, and media or scene ids that don't exist.
- **Raw HTML** is not allowed in Markdown (`.md`) bodies, and the content lint rejects it. Astro 7 renders Markdown and MDX with Sätteri, which by default copies raw HTML into the page unchanged, so the build itself would not stop it.
- The content lint is a standalone script that parses every body with an MDX parser. It does not hook into Astro's Markdown processor, which changed from remark to Sätteri in Astro 7 and can change again, and it runs without an Astro build, like the rest of `pnpm check`.
- **Typography is typed in the source.** Hungarian text uses „…” quotation marks and a spaced en dash (–). English text uses “…” and an em dash (—). Sätteri's smart punctuation can only turn straight quotes into English curly quotes, so the `quotes` and `dashes` conversions are off (see the Astro configuration). The content lint flags straight double quotes and `--` in prose, in Markdown, MDX and JSON strings alike. One rule therefore covers content files, interface strings and Pages CMS edits.
- **Frontmatter is YAML, so values that contain `: ` must be quoted** (`title: "Forma: a new identity"`). An unquoted one is a YAML error; the content lint reports it with that advice instead of crashing.
- Themes: `meta.json` picks a theme from those defined in `styles/themes.css` (for example `ink`, `paper`); a theme remaps semantic tokens, never raw values.
- **Drafts:** `status: "draft"` items build only on preview deployments. They are excluded from public routes, sitemaps, `llms.txt`, Markdown twins, search indexes, feeds and social images, and their media keys are never listed in public output.

**URLs and languages**

- Every URL has a language prefix: `/hu/...` and `/en/...`. The root `/` redirects to `/hu/` with a host-level redirect (`_redirects`), not an HTML meta refresh. There is no automatic redirect based on browser language.
- `lib/routes.ts` is a pure function from validated records and `site.json` to a route map: route key → localized path per language (`page:contact` → `/hu/kapcsolat/`, `/en/contact/`; `work:forma` → `/hu/munkak/forma-arculat/`, `/en/work/forma-identity/`). `getStaticPaths()` reads this map; so do navigation, featured links, canonical URLs, the language switcher, sitemaps and `llms.txt`. Nobody builds a URL by replacing a language prefix in a string.
- Astro's i18n routing is not configured at all: languages, segments and slugs come from `lib/routes.ts`. The built output is the same, and the starter showed why the block must go: with `prefixDefaultLocale: true`, Astro's i18n middleware answers 404 for any page outside `/hu/` and `/en/` (it broke `/_specimen` in dev). `routing: "manual"` would require a middleware file we have no use for.
- Every page sets `lang`, a self-referencing canonical URL, reciprocal absolute `hreflang` links (including itself) and `x-default`, and links to its twin using the language's own name ("Magyar", "English"). CSS uses `:lang(hu)` for hyphenation rules.
- The trailing-slash policy is one value in `site.json` used by Astro, the route map, the link checker and the host. It matches the current production site to avoid a redirect on every URL (open decision).
- Unknown paths return a real HTTP 404 with a localized 404 page. `src/pages/[locale]/404.astro` builds to `/<locale>/404/index.html`; a small `astro:build:done` hook moves it to `/<locale>/404.html`, where static hosts look for the nearest 404 page. The root `404.html` uses the default language.

**Translation policy**

- Core pages (`requiredPages`), navigation, footer, shared items and interface strings are required in every enabled language. A missing one fails the build.
- Case studies and journal posts are required in every language unless `meta.json` opts out explicitly (`"locales": ["hu"]`). An opted-out item has no alternate link, no language-switch target (the switcher goes to the other language's work index) and no sitemap entry in the other language. Opting out is a visible, reviewed decision, never an accident.
- Pages never fall back silently to the other language: no English text under a Hungarian URL.

**Translation workflow**

1. Each item has a source language (`sourceLocale`). A translation stores `sourceHash`, the hash of the source file it was made from.
2. `pnpm i18n:status` lists missing translations and, separately, stale ones whose source changed since.
3. An agent translates in a pull request using the `translate-content` skill and the glossary (`content/i18n/glossary.json`: brand terms, service names, tone rules); a native speaker approves; `pnpm i18n:lock` records the new hash.
4. CI fails on missing translations. Stale translations warn on `dev` and fail a release to `main`. The approved older translation stays live until its replacement is approved.

**Media**

- Media never goes in git (test fixtures and screenshot baselines excepted, see section 14). `pnpm media:push <file>` uploads the original to object storage (R2, EU jurisdiction) and adds a manifest entry with its size, focal point and alt fields to fill. The starter's local driver writes to `tests/fixtures/media-store/` under the same key scheme, so it builds without credentials.
- **Placeholders (LQIP) are not adopted yet.** The usual blurred placeholder is an inline `style` attribute, which the hashed CSP blocks (hashes cover `<style>` elements, not style attributes). If placeholders prove worth it, use a dominant-colour class generated into CSS or a tiny `data:` image (`img-src data:` is already allowed).
- **Immutable keys:** storage keys contain a content hash (`originals/<sha256-12>/<name>.<ext>`). A changed file gets a new key; an existing key is never overwritten. The manifest `id` stays stable for the content files, so replacing an image is a one-line manifest diff and every old release still points at the bytes it shipped with. Keys are never deleted automatically; `pnpm media:gc` removes only keys not referenced by any release in the last 90 days.
- Images: the build generates AVIF and WebP variants at set widths from the originals; components request images by media id and intended display width. CI caches the generated variants between runs so builds stay fast as the library grows.
- Video: a streaming service (Cloudflare Stream or Mux) with adaptive bitrate; the manifest stores the stream id and poster image. Videos with speech have captions per language.
- Scene assets (`.glb`, `.riv`, `.splinecode`, KTX2 textures) live in storage under `scenes/`, compressed (Meshopt or Draco for meshes, KTX2 for textures) and referenced by media id from the scene's `scene.json`.
- Media is served from its own origin (for example `media.example.com`) with correct content types and CORS for scene assets; the content security policy lists that origin. Staging verifies real asset URLs, response types and CORS before release.

## Design system

Design tokens in DTCG JSON are the one source for colour, space, type and motion; CSS and JavaScript read generated files, and raw values outside tokens fail the lint. `DESIGN.md` explains how to use them.

**Tokens**

- Format: DTCG 2025.10 JSON in `tokens/`, three tiers: primitives (palette, space scale, type scale, radius, durations, easings), semantic (`surface`, `text`, `accent`, `border`, `focus`), and component tokens only where a component needs them.
- Build: `scripts/tokens.ts` (about 175 lines, no dependency) generates `styles/tokens.css` (custom properties inside `@layer tokens`), `styles/themes.css` and `motion/tokens.js` (durations in seconds and GSAP ease names), so CSS and animation share one timing language. It resolves aliases and writes `oklch()` colours, and in `--check` mode fails on drift, on a theme pair under 4.5:1 contrast, and on a role name that collides with a primitive (`color.focus` and the role `focus` would both become `--color-focus`). Style Dictionary or Terrazzo stays the upgrade path if Figma sync or more output formats are needed.
- Fluid sizes: the same token files hold them, and the fluid-design CLI (`fluid-design-cli`, a pinned dev dependency) generates them. A size token carries `$extensions.fluid`: `$value` is the desktop size and `phone` the phone size, plus `role` (`display`, `copy` or `space`) where it is not the default. `tokens.ts` skips those tokens; `fluid generate` writes them into `styles/fluid/fluid.css`, imported into the `tokens` layer. `fluid.config.json` holds the mode and the two widths, and nothing else: no sizes. `pnpm tokens`, `dev` and `build` run both generators, and `pnpm check` runs `fluid check` (output current, plus an audit of the CSS for unguarded viewport and container units). `fluid add step-4 96/40` adds a size to the token file, changing only that token's lines.
- Themes remap semantic tokens under `[data-theme="..."]` in `styles/themes.css`; case studies choose a theme by name.
- Figma: designers edit the same token files through Figma variables import/export; the JSON in git wins on conflict.
- Naming: primitives `--color-ink-500`, `--space-4`, `--step-2` (type), `--ease-out-expo`, `--duration-md`; theme roles `--color-surface`, `--color-text`, `--color-text-muted`, `--color-accent`, `--color-focus`. Components use roles, never primitives.
- Fluid type and spacing: the starter uses `range` mode, one `clamp()` per token between a 360 and a 1440 viewport. A site built from a drawn design frame switches to `frame` mode (the page is a proportional copy of the frame, type damped by its role) by changing `mode` and the frame size in `fluid.config.json`; the token files do not change. The size tokens are registered as `<length>` with `@property`, and every value that needs a newer feature sits behind `@supports` after a plain one ([research](research/fluid-sizing.md)). Other custom properties that animate are registered with `@property` so they transition smoothly.

**DESIGN.md**

Tokens say what values exist; `DESIGN.md` says how to use them, for agents and people: art direction, composition rules, copy-length examples per component (headline, summary, card), image crop and focal-point rules, motion principles (what moves, how fast, what never moves), and the do/don't examples a reviewer would otherwise repeat in every pull request. It stays under 300 lines and links to the specimen page.

**Specimen page**

A route built in development and on preview builds only (`/_specimen`, `noindex`, never in production output) renders every section component with stress content: long Hungarian and German headlines, empty optional fields, real images with extreme crops, narrow cards, keyboard focus states, every theme, and reduced motion. It also includes inline sequences where a missing space would show: links and emphasis inside a sentence, tag lists, a credit line, and a date next to a label. Preview deployments include it, so the screenshot comparison against staging covers it and agents and designers see regressions in one place. (The first draft said both "excluded from production builds" and "part of the screenshot comparison"; the starter's screenshots run on the production build, so the specimen is compared on previews.) In the starter it has already earned its place: it showed Hungarian hyphenation splitting a 44-letter heading and every inline sequence keeping its spaces, which confirms `compressHTML: true`.

**CSS architecture**

- Layer order is declared in `styles/index.css`: `@layer reset, tokens, base, layout, components, utilities, overrides;`. stylelint rejects any other layer name. **Every layered stylesheet repeats that statement at its top.** Lightning CSS drops the bare statement when it bundles, and Astro may put a component's CSS before the shared stylesheet, so whichever stylesheet a page meets first fixes the order. In the starter, one element stylesheet loaded first and made `components` the lowest layer, so `base` rules silently beat it.
- Component styles live in the component (a scoped `<style>` in its `.astro` file, or `@scope` in a plain CSS file for build-free use), so each page loads only the CSS of the components it renders.
- Components respond to their container (container queries), not the viewport, so they work in any column.
- Logical properties (`margin-inline`, `padding-block`) throughout; Hungarian headlines get `hyphens: auto` via `:lang(hu)`.
- `base.css` handles `prefers-reduced-motion`, `prefers-contrast` and visible focus styles for the whole site.
- Every image and video has `width` and `height` or an `aspect-ratio`, so nothing shifts when media arrives.
- **De-emphasis uses the muted colour role, never `opacity`.** Opacity mixes the text into whatever is behind it, and
  the contrast check in the tokens cannot see the result. In the starter, questions dimmed to 0.55 opacity failed axe.
- **Anything content can lengthen wraps.** A navigation, a tag list or a row of labels grows when an editor adds an
  item, so it uses `flex-wrap` and a gap, and the grid around it has a column gap. A logo or icon that is a replaced
  element (an `<svg>` or `<img>` with a percentage size) in an `fr` column gets a `min-inline-size`: replaced
  elements count as compressible, and in the starter the logo shrank to 0 px when a fourth nav link arrived. The
  overflow test runs with the longest real navigation.
- Lint: stylelint blocks hex and functional colours, `px` units, raw spacing, raw font sizes and raw z-index values outside the generated token files; `!important` and the 1 px visually-hidden clip only in `styles/overrides.css`. It reads the `<style>` blocks of `.astro` files through `postcss-html`.
- Budget: the CSS every page loads (reset, tokens, base) stays under 10 KB brotli. Measured in the starter: 2.4 KB.

**Fonts**

- Self-hosted through Astro's Fonts API with the local provider (`fontProviders.local()`), which writes the
  `@font-face` rules, hashes the files and generates fallback metrics to avoid layout shift. The files come from
  `@fontsource-variable/*` packages in `node_modules` plus files in the repository, so builds need no font network
  access.
- **Three faces per family, by `unicode-range`:** Fontsource's `latin`, Fontsource's `latin-ext`, and a file cut
  for the letters the source language needs beyond `latin`. For Hungarian that is ő, Ő, ű and Ű (U+0150–0151,
  U+0170–0171): about 2 KB per family, cut from the `latin-ext` file by `pnpm fonts:hu` (fonttools `pyftsubset`,
  all layout features kept), stored in `src/assets/fonts/`. Where ranges overlap, the browser uses the face declared
  last, so a Hungarian page fetches `latin` and the 2 KB file, and `latin-ext` loads only for other letters (decision
  0012). Before it, Hungarian pages fetched `latin-ext` for four letters: 86 KB for Inter and 34 KB for Fraunces.
- **Declare `latin` first.** Astro measures the fallback font's `size-adjust` from the first face's file. With
  `latin-ext` first it computed 134% instead of 107%, and the Hungarian home shifted by 0.14 when the font arrived.
- `pnpm fonts:check` opens every built WOFF2 with fontkit and fails if the files of a family, by their
  `unicode-range`, miss any of áéíóöőúüű (both cases), „ ” “ ’ – — or …. Display typefaces are checked before the
  design is signed off. A new source language gets its own small file and its own entry in that list.
- **Only the headline font's `latin` file is preloaded,** and only on pages whose first screen uses it (Inter in
  the starter, 47 KB). The layout writes the `<link rel="preload">` from Astro's `fontData`: faces from the local
  provider carry no subset name, so `<Font preload={[{ subset: 'latin' }]}>` matches nothing and silently preloads
  nothing.
- Measured on the home pages (Lighthouse, simulated mobile, median of five):
  - **Both Fontsource files preloaded** (130 KB): the fonts competed with the LCP image.
  - **`latin` preloaded, `latin-ext` on demand:** LCP 1.88 s, about 2.0 s on the Hungarian home in later runs.
  - **No preload:** the same LCP, and the Hungarian CLS rose from 0 to 0.016.
  - **`latin` preloaded plus the 2 KB Hungarian file** (with the changes in Performance below): LCP 1.58 s on both
    home pages, CLS 0.

## Runtime: elements, motion, scenes and engines

Behaviour is plain JavaScript in light-DOM custom elements, all motion runs on one loop, content names creative experiences by intent, and every rendering library sits behind the same adapter so it can be swapped without touching content.

**Custom elements**

- One file per element in `elements/`, prefixed `site-` (`site-reveal`, `site-magnetic`, `site-marquee`, `site-video`, `site-scene`). Entrances when a page appears are not elements: see **Arrival** below.
- Light DOM only, no Shadow DOM (`attachShadow()` is banned by lint in authored code): global and component CSS apply, and agents and crawlers see the content.
- Progressive enhancement: the content is in the HTML; the element only adds behaviour.
- Configured through attributes (`data-*`), documented in a header comment: attributes, events, dependencies, reduced-motion behaviour.
- Set up in `connectedCallback`, torn down in `disconnectedCallback` (listeners, observers, GSAP contexts, scenes). Required, because client-side routing and the back-forward cache may remove, re-add or restore elements. Teardown is idempotent, and **set-up restores the initial interactive state**, not only the listeners: in the starter, `site-scene` left its start button disabled after a load, so a removed and re-inserted scene could never start again. The ten-remount test caught it.
- State that CSS and tests need is exposed as attributes (`data-state="loading|ready|error"`, `data-playing`, `data-pending`, `data-revealed`), never by reaching into the module.
- **An element never hides what someone may have seen.** `site-reveal` decides after the page has arrived (see **Arrival**): on screen or above it, it stays as it is; entirely below the viewport, it hides there (`data-pending`) and reveals once when scrolled to (`data-revealed`). Nothing is hidden before JavaScript runs, so no failsafe is needed. Elements that start playing because the page appeared (reveals, `visible`-tier scenes) await `arrival()` from `motion/arrival.js`, which also covers prerendering: a prerendered page arrives only on activation.
- Imported only by the `.astro` component that renders it, so a page loads an element's script only if it uses it. Guideline: under 150 lines per element.
- **One copy per page.** Astro emits a component's `<script>` once per page, but two components that each import the
  same element produce two scripts. When several section components need one element, its import lives in a
  script-only component (`src/components/scripts/RevealScript.astro`) that each of them renders. In the starter,
  home loaded eight module scripts, several with the same contents, before this; Lighthouse counted every one of
  them in the simulated LCP.

**Motion**

**Arrival** (how a page appears; research and measurements in `docs/research/motion-orchestration.md`)

- **One thing animates a page's arrival:** the view transition, or the page's entrances after the transition has finished, never both at once. The starter's work-index heading faded up underneath the 250 ms root cross-fade on every link navigation, and a refresh had only the fade-up; that overlap is what read as "it animates twice", though every element animated once.
- **The decision is made before the first frame**, by `motion/gate.js`: a classic script with no imports, written inline as the first script in `<head>` (right after the CSP; hashed in it, `lib/motion-gate.ts`). It sets on `<html>`: `data-motion` (unless reduced motion), `data-arrival` (`load`, `site` or `history`, from `navigation.activation` with a navigation-timing fallback), `data-arrival-static` when this arrival shows the page at rest, and `data-arrived` once the page is shown and any view transition has finished (`pagereveal` → `viewTransition.finished`; a 3 s timeout after the page is shown so nothing stays held). It exposes the same as `window.siteMotion`, read through `motion/arrival.js`.
- **Entrances are CSS, written into the HTML.** Content in the first screen carries `data-enter="rise|fade|scale|words"` and `data-enter-order="0"–"5"` (120 ms steps). Under `html[data-motion]` it is held at its first keyframe from the very first frame (`animation-play-state: paused`, so a transition's snapshot shows it hidden) and runs on `data-arrived` (`styles/motion.css`). Headings that rise word by word are split at build time (`SplitWords.astro`: real spaces between `<span class="word">`s, 45 ms apart), so nothing waits for JavaScript to split them and they read as normal text. If the module scripts fail, the entrances still run; without JavaScript or with reduced motion nothing is hidden.
  **Nothing in the first screen starts at exactly opacity 0: split words start at 0.01.** That is invisible to the eye
  but painted, so Chrome registers it on the first frame (the trick Shopify's Dawn theme uses). At 0, Chrome's handling
  has varied by version: once the heading's LCP came only after the whole cascade, and two of the starter's pages went
  from 0.9 to 2.2–2.6 s. Measured on 21 December 2026 with the 0.01 start: home 1.58 s, contact 0.90 s, the same as the
  old 0.25 start that read as grey. `fade`, `rise` and `scale` (from 0) are for eyebrows, ledes and other content smaller
  than the heading or image, and a hero picture or poster never fades in.
- **Two arrival modes**, set in `content/site.json` (`motion.arrival`) and written to `<html data-arrival-mode>`:
  - `leave-enter` (default): on a link within the site, the old page fades out over the new one (`::view-transition-old(root)`, 420 ms), whose entrances are held; they run when the transition has finished.
  - `crossfade`: the browser's cross-fade alone; a link within the site shows the new page at rest (`data-arrival-static`), and entrances play only on a fresh visit or reload.
  - Back and forward always show the page at rest, in both modes.
- **Choreography that is more than CSS** (GSAP timelines) awaits `arrival()` and checks `arrivesAtRest()` to jump to its end state; it never starts on `DOMContentLoaded` or `astro:page-load`, which fire before a transition has finished.
- **Tests:** `tests/e2e/motion.spec.ts` samples every frame of every arrival and fails if an entrance moves during a transition, if `data-arrived` comes before the transition ends, or if anything seen is hidden again. It covers both modes, back/forward, reduced motion, no JavaScript and failed module scripts. Playwright never prerenders (Chrome turns prerendering off whenever DevTools is attached), so `pnpm lab:prerender` runs plain headless Chrome over an instrumented copy of `dist/`, with and without prerender, and requires one entrance after the transition. Measured: the work-index heading held at 0 through the whole 440 ms transition, then rose once, prerendered or not.

**Motion**

- `motion/ticker.js` is the one animation loop, built on `gsap.ticker`. Lenis and engines that accept an external loop subscribe to it; nothing else calls `requestAnimationFrame` directly.
- CSS first: scroll-driven animations (`animation-timeline: view()`) for scrubbed effects (progress bars, parallax), a CSS animation for entrances (**Arrival**) and a CSS transition for one-shot reveals. A one-shot "appear once" reveal is not what scroll-driven animations do, since they run backwards when the reader scrolls back, so `site-reveal` is an IntersectionObserver that sets one attribute (0.4 KB with the reduced-motion switch). GSAP for choreography only: timelines, pinning, SplitText (for effects beyond words rising, such as lines or characters), Flip. A page that needs only entrances and reveals ships no GSAP.
- Because the one loop is `gsap.ticker`, a page with a scene but no choreography loads GSAP core (about 25 KB) in the scene's tier, not before. Count it in that scene's activated weight on such pages.
- Lenis is off by default. It is turned on per page only where weighted scrolling is part of the creative concept and real-device testing shows it helps, and only on fine-pointer devices (`syncTouch: false`). It runs with `autoRaf: false`, stepped from the shared ticker in milliseconds, with `lagSmoothing(0)` (see Appendix B). Anchors, keyboard scrolling, focus moves and history restoration must keep working.
- `motion/reduced.js` exposes the reduced-motion state and updates on change; GSAP setups go through `gsap.matchMedia()`. Reduced motion means no smoothing, no parallax and no autoplaying scenes; content stays fully visible. A change while the page is open stops running motion or switches it to its static equivalent.
- Anything that moves automatically for more than five seconds has a visible pause control (WCAG 2.2.2).
- Easings and durations come from `motion/tokens.js`, generated from design tokens.
- The official GSAP agent skills are installed in the repository so agents write current GSAP.

**Loading tiers**

Every byte belongs to one of four tiers, and the tier is visible in the code.

| Tier | What loads | Rule |
| --- | --- | --- |
| Shell | Shared CSS (reset, tokens, base), truly common behaviour | No scene code, no vendor preloads, no engine `modulepreload` |
| Page | The page's HTML, its components' CSS and small element scripts | The first view is complete and usable without JavaScript |
| Near viewport | Scenes with `load="visible"`: imported when their section is within half a screen of the viewport, the scene's own poster has painted, and the browser is idle | Never before first paint or before the poster, never while the page is being prerendered, nothing beyond the margin |
| On interaction | Scenes with `load="interaction"`: imported only after a named button press | Until pressed, only the poster and the button exist; zero engine bytes |

Conditional markup alone does not isolate assets: bundlers hoist shared chunks and add `modulepreload` hints. So scenes are imported only through dynamic `import()` inside a guarded loader, there is no barrel module that statically imports several scenes or engines, and shared layouts never import a heavy package at the top level. CI proves it in three ways:

- **Lint:** ESLint rejects a static import of `scenes/` or `engines/` anywhere outside them, including in the scripts of `.astro` files.
- **Bundle graph:** a small Vite plugin records which output chunks contain scene or engine modules (`.astro/asset-classes.json`), so later checks don't depend on chunk names.
- **Requests:** the asset-isolation test (section 13) records every request on the built pages and fails if a page fetches one of those chunks when it shouldn't. The budget report flags the same leak.

One trap when testing this: a bare side-effect import of a scene (`import './scenes/x/index.js'`) is removed by tree-shaking, because the module only exports functions. The realistic leak is a layout that uses the import, and that is what the fixture plants.

**Scenes and engines: two layers**

- **Scenes** (`scenes/<id>/`) are creative experiences named by intent: `ink-reveal`, `hero-orbit`. Content refers only to scene ids (`meta.json` → `"scene": "ink-reveal"`; MDX → `<Scene id="ink-reveal" />`). A scene folder holds its code (`index.js`), its asset references (`scene.json`: engine, media ids, poster, still-frame support) and a `README.md` with its measured weight.
- **Engines** (`engines/<name>/`) are library adapters: renderer creation, pixel-ratio caps, context-loss handling, resize and disposal for Three.js, OGL, Rive and Spline. Scenes build on them.
- Replacing a library means re-implementing a scene on another engine and re-authoring its assets where formats differ (a `.riv` file does not become a `.glb`); the scene id, its poster and every content file stay the same.

```js
// scenes/registry.js: each entry becomes its own lazily loaded chunk; list only implemented scenes
/** @type {Record<string, () => Promise<import('./contract').SceneModule>>} */
export const scenes = {
  'ink-reveal': () => import('./ink-reveal/index.js'),
};
```

```ts
// scenes/contract.d.ts (documented in docs/engine-contract.md): every scene implements this, usually through an engine adapter
interface SceneModule {
  mount(host: HTMLElement, opts: {
    canvas: HTMLCanvasElement;
    assets: Record<string, string>;   // resolved URLs from scene.json media ids
    ticker: Ticker;                   // the shared loop
    signal: AbortSignal;              // aborted on removal or navigation
    reducedMotion: boolean;
    maxDpr: number;
  }): Promise<SceneInstance>;         // resolves only after the first valid frame is drawn
}
interface SceneInstance {
  play(): void;
  pause(): void;
  resize(width: number, height: number, dpr: number): void;
  setReducedMotion(reduced: boolean): void;  // live preference change
  renderStill?(): void;                      // one static frame, if the scene supports it
  dispose(): void;                           // idempotent; frees GPU memory, listeners, workers, timers
}
```

`<site-scene scene="ink-reveal" load="visible" data-assets='{"image":"/_astro/…"}'>`, with the poster `<picture>`, the start button and a `role="status"` line as children in the HTML, behaves the same for every scene:

1. The poster image and any meaningful text are in the HTML, so the first paint never waits for a scene. Decorative canvases are `aria-hidden`; an interactive scene provides equivalent content and real DOM controls.
2. It loads according to its tier (`visible` or `interaction`), checks reduced motion and capabilities (WebGL 2, memory hints) first, and keeps the poster if the browser can't run it. A `visible` scene waits until its poster has loaded (or failed) and a frame has been presented before it asks for idle time and imports its code: the picture comes first, and scene code stays out of the window in which the first screen is measured. On the starter's home, the hero scene started loading before its own poster had painted.
3. Duplicate loads are guarded; after every `await` the loader checks the abort signal and stops if the element was removed. A partially initialised scene is disposed.
4. The canvas is revealed only after `mount` resolves on the first valid frame; until then the poster stays. On error or WebGL context loss the poster comes back, controls are restored, and an interactive scene offers a retry.
5. It pauses when off-screen or when the tab is hidden, and resumes on return. On `pagehide` it pauses; on `pageshow` from the back-forward cache it resumes without mounting a second instance. Repeated activation or navigation never multiplies canvases, listeners or loops.
6. At most one heavy scene animates in the viewport at a time; the scene manager pauses the others.
7. Pixel ratio is capped at 2 (1.5 on small screens), and scenes may lower it further when frames run slow. For scale: a 1440 × 900 viewport draws 5.18 million pixels per pass at DPR 2 and 2.92 million at DPR 1.5, 44% fewer (frame rate does not improve in proportion).

**Choosing the tool: start low, escalate with evidence**

| Need | Start with | Escalate to, and when |
| --- | --- | --- |
| Transitions and simple scroll reveals | CSS, scroll-driven animations, Web Animations API | GSAP + ScrollTrigger only for coordinated timelines or precise pinning |
| Smooth scrolling | Native scroll | Lenis only when the concept needs it and device tests show improvement |
| Simple drawing, gradients, a single shader | SVG, Canvas 2D or OGL | Three.js when the scene needs a scene graph, loaders or post-processing; profile pixel count and passes |
| Interactive 3D | Three.js `WebGLRenderer` (WebGL 2) and GLSL | `WebGPURenderer` (with its WebGL 2 fallback) per scene when it needs TSL or compute, after comparing cold start and frame pacing on real devices |
| Designer-authored animation | Rive (`canvas-lite`) with `.riv` files | Rive `webgl2` only for Rive Renderer features; Spline runtime only on campaign pages |
| Custom simulation or heavy math | Plain JavaScript, a worker, or `OffscreenCanvas` | A WASM library (for example Animato) after benchmarking on representative hardware |

**Supported engines**

| Engine | Use it for | Package choice | Size measured 17 Dec 2026 (brotli) |
| --- | --- | --- | --- |
| GSAP + ScrollTrigger + SplitText | Choreographed motion, text effects | `gsap` 3.15 | 43 KB (core alone 25 KB) |
| Lenis | Weighted scrolling on desktop | `lenis` 1.3 | 6 KB |
| OGL | Light WebGL: shaders, image effects, simple meshes | `ogl` 1.0 | 13.2 KB for the starter's whole `ink-reveal` scene, OGL included (Three.js minimal scene: 108 KB) |
| Three.js | 3D scenes, shaders, WebGL backgrounds | `three` r187; `WebGLRenderer` by default | 108 KB minimal scene; 152 KB whole build; 241 KB whole WebGPU build |
| Rive | Interactive illustrations, state machines | `@rive-app/canvas-lite` by default; `webgl2` only for Rive Renderer features | 356 KB lite; 982 KB webgl2 (JS + WASM) |
| Spline | Campaign pages and prototypes | `@splinetool/runtime`; core pages export to glTF and use a Three.js scene | 1,760 KB (JS + WASM) |

Sizes are esbuild-minified bundles plus any WebAssembly file the runtime fetches. A new engine needs an adapter, a decision record, a measured size and a row here. Candidates not yet adopted: Animato (no published size; adopt only behind the contract after benchmarking), Paper Shaders.

**Page transitions**

- Default: separate pages with ordinary links and cross-document view transitions (`@view-transition { navigation: auto; }`). Since Firefox 162 this works in all major browsers; older browsers simply load the next page normally. The baseline must work before transitions are added.
- How a page appears after the transition is part of **Arrival** above.
- **The opt-in is inline in every page's `<head>`, never in a stylesheet.** The layout writes `<style>@view-transition{navigation:auto}@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}</style>` before any stylesheet (`lib/view-transition.ts`), and its hash is added to the CSP. In the starter, with the opt-in in the bundled stylesheet, 12 header-link navigations ran a transition 0 times in Chrome and 5 times in Playwright's Chromium, at random. Inline, they ran 12 of 12 in both. Pages that transition only sometimes make their entrances look different on every click. A browser test clicks 12 times and requires 12 transitions, and none under reduced motion.
- Option, decided per concept: if the site needs one continuous 3D scene or audio across pages, use Astro's `<ClientRouter />` with `transition:persist` on the shared `<site-scene>` stage, in a dedicated layout, never the base layout. Then elements must re-initialise on `astro:page-load`, focus moves to the new page's heading, page-scoped scenes are disposed on `astro:before-swap`, and analytics records page views manually. Listeners use the event names as strings (`'astro:page-load'`); Astro 7 removed the `TRANSITION_*` constants.
- **This option costs us Astro's CSP.** Astro's Content Security Policy is not supported together with `<ClientRouter />`. Choosing client routing therefore also means one of two things:
  - a CSP we maintain ourselves, sent as a header from `public/_headers`, with script and style hashes computed by a post-build script over `dist/`, plus a test that fails when a page has an inline script or style the header does not cover;
  - or a weaker policy, recorded in a decision record.
- The default (separate pages) keeps Astro's generated CSP. This trade-off belongs to decision 0006.
- Speculation rules (an inline `<script type="speculationrules">`, hashed in the CSP) prefetch likely next pages in Chromium browsers; other browsers ignore them. Astro's own JavaScript prefetch is turned off (`prefetch: false`). Scenes never load while a page is being prerendered (`document.prerendering`).

## Performance and accessibility budgets

Every page template must meet its budgets in CI; a page over budget fails the build. Budgets live in `budgets.json` per template; raising one needs a decision record. For reference, our test page built with Astro shipped 2.6 KB in total and scored 100 in Lighthouse on simulated mobile.

**Units.** KB means KiB of brotli-compressed bytes (quality 11), as in the measurements. JavaScript budgets count everything that runs before first interaction: our modules, inline scripts and third-party code, including GSAP and Lenis. They exclude scenes and engines, which load later by tier.

**Lab budgets (per template, in CI)**

| Measure | Budget | Checked by |
| --- | --- | --- |
| JavaScript before first interaction: contact, legal, 404 | ≤ 10 KB | `scripts/budget.ts` on the build output |
| JavaScript before first interaction: other content pages without choreography | ≤ 25 KB | `scripts/budget.ts` |
| JavaScript before first interaction: home, case study (GSAP + Lenis allowed) | ≤ 60 KB | `scripts/budget.ts` |
| Scene or engine code on pages without a scene, or on an inactive `interaction` scene | 0 bytes | asset-isolation test (Playwright request log) |
| Scene weight after activation | recorded per scene in its README; cap approved before launch | `scripts/budget.ts`, code review |
| CSS loaded on every page | ≤ 10 KB | `scripts/budget.ts` |
| CSS per page in total | ≤ 30 KB | `scripts/budget.ts` |
| Largest image on first screen | ≤ 150 KB, AVIF, width and height set | `scripts/budget.ts` |
| Largest Contentful Paint (simulated mobile) | ≤ 2.0 s | Lighthouse CI |
| Total Blocking Time | ≤ 150 ms | Lighthouse CI |
| Cumulative Layout Shift | ≤ 0.05 | Lighthouse CI |
| Lighthouse performance | ≥ 95; ≥ 90 on templates with a scene in the first screen | Lighthouse CI, median of five cold runs |
| Lighthouse accessibility / SEO | 100 / ≥ 95 | Lighthouse CI |

**Measured in the starter** (21 December 2026, after it was rebuilt as its own demo site with nineteen section types and six scenes; Astro 7.5.2, Lighthouse 13.9, simulated mobile, median of five runs, served with brotli like a CDN):

- **JavaScript before interaction:** 8.3 KB on home, 7.7 KB on Benchmarks, 6.8 KB on the case study with a scene, 1.6 KB on the other case studies, 1 KB on contact and 404.
- **JavaScript reached later:** 48.2 KB on home for the shared motion runtime and the meter, plus 13.8–15.5 KB per scene once it activates.
- **CSS:** 3.7 KB on every page, 11.7 KB per page at most.
- **First image:** at most 50.3 KB AVIF.
- **Lighthouse:** performance, accessibility, best practices and SEO 100 on every audited page.
- **Timings:** LCP 1.58 s on home, about 0.9 s elsewhere; TBT 0; CLS 0.

Details in Appendix A. The budgets stay as they are.

**What decides the lab LCP.** Lighthouse does not report the LCP it observed: it simulates a slow phone from the
trace (Lantern), and every request that started before the observed LCP counts against it. So the levers are less
"make the image smaller" than "make the largest element paint early, and start nothing else before it":

- The element that can be the LCP is painted from its first frame: a picture at full opacity, split words at 0.01 (see **Arrival**).
- Nothing optional starts before it: scene code waits for its poster (**Scenes**), each shared script loads once
  (**Custom elements**), and font files that the first screen does not need are not fetched (**Fonts**).
- The first image is `fetchpriority="high"`, eager and `decoding="sync"`, so its paint does not wait for an async decode.
- Measure as a CDN serves: compressed, and warm. The starter's `scripts/serve.ts` compresses each file on first
  request, so the first Lighthouse run per URL sees about 60 ms of server time, and the simulation scales it up.

In the starter these four changes moved the home LCP from 1.88–2.03 s to 1.58 s, with the same 50.3 KB hero image.

The budget report lists, per page, JavaScript before interaction, JavaScript reachable later by dynamic import (near viewport, on interaction), CSS, preloaded fonts and the first-screen image; WASM, video and models are added when a page has them. It follows each page's module scripts through their static imports in `dist/`. Vite writes dynamic imports with template literals (``import(`./x.js`)``), so the parser must accept backticks. The starter's first version reported "0 KB later" everywhere until it did. Pull requests show the change against `dev`. Lighthouse runs record the tool version, throttling and the spread across runs.

**Field budgets (after launch, 75th percentile, mobile and desktop separately once the sample is large enough)**

| Measure | Budget | Checked by |
| --- | --- | --- |
| Largest Contentful Paint | ≤ 2.5 s | real-user monitoring |
| Interaction to Next Paint | ≤ 200 ms | real-user monitoring |
| Cumulative Layout Shift | ≤ 0.1 | real-user monitoring |

**Motion on real devices (before each release with a new or changed scene)**

A repeatable 10-second scroll on an iPhone with Safari and a mid-range Android phone with Chrome, recording time to first scene frame, slow frames, the 95th-percentile frame interval and input response, plus a two-minute run for heat and memory. For reference, a frame has 16.7 ms for all work at 60 Hz and 8.3 ms at 120 Hz.

**Accessibility (WCAG 2.2 AA)**

- Reduced motion: no smooth scrolling, parallax or autoplaying scenes; all content stays visible and readable; a live change of the setting is honoured.
- Canvases are `aria-hidden`; any meaning they carry is also in the HTML next to them. Auto-moving content longer than five seconds can be paused.
- Every interactive element is reachable by keyboard with a visible focus style; hover effects never hide focus; focus is never trapped.
- Split headings keep real spaces between word spans and split only into words, so screen readers read them as normal text; anything split finer uses SplitText's screen-reader handling.
- Colour pairs in semantic tokens are checked for 4.5:1 contrast in CI. Text that is dimmed or partly faded (a
  starting state, a question not yet reached) is checked as it is shown. The axe run uses reduced motion and never sees a starting state, so Lighthouse CI
  (motion on) and a contrast test in `motion.spec.ts` cover those, and dimming uses the muted role (**CSS architecture**).
- Small links and buttons have a target of at least 24 × 24 CSS pixels, or enough space around them (WCAG 2.5.8). In
  the starter the two-letter language link failed it until it got a minimum width.
- Alt text is required per language for published media (schema check); videos with speech have captions.
- Each page declares its `lang`; language twins link to each other.
- Pages work at 320 px wide and at 200% zoom without clipped translations, and no width scrolls sideways: the test checks 320, 768, 1280 and 1920 px. In the starter, 320 px alone missed full-bleed media that overflowed on desktop only. Reading order follows the visual order.
- Testing: axe runs on every template in CI; a keyboard and VoiceOver pass happens before each release to `main`. An automated score alone does not establish compliance.

## Agent interface

Agents work through git, a small CLI and written conventions; there is no custom MCP server for the repository, because files and commands are cheaper and clearer for agents.

**AGENTS.md (under 200 lines, links to ARCHITECTURE.md and DESIGN.md)**

- What the site is, the folder map and the Astro boundary.
- How to: add a case study, add a section type, add an element, add a scene, add an engine, translate, upload media, release.
- Commands and budgets.
- Starter rules: find the source file and the nearby component before editing; preserve ids and slugs; never edit generated output; reuse existing tokens, templates and scene ids; explain the cost and removal path of any new dependency; keep shared facts apart from translated prose and update every language or report the translation as stale; keep essential content visible with scripts off; run the focused checks, then `pnpm verify`; report untested behaviour honestly.
- Never: push to `dev` or `main`; put media in git; add a client framework; use raw colours or sizes; import a vendor engine outside `engines/` and `scenes/`; call `attachShadow()`; print secrets.

**Skills** hold stable method only; anything that changes often (lists of projects, clients, tags) stays in content files.

- **Installed in the repository** (`.agents/skills/`, pinned in `skills-lock.json`; the root `AGENTS.md` lists them with sources):
  - `astro`, updated for 7.5;
  - GreenSock's `gsap-*` skills and Darkroom's `lenis`;
  - `threejs-fundamentals` and `threejs-shaders`;
  - Cloudflare's `cloudflare`, `wrangler`, `workers-best-practices` and `web-perf`;
  - `playwright-cli`;
  - `accessibility`, `core-web-vitals`, `performance` and `vite`.
- **Recommended at user level** (`~/.claude/skills` or `~/.agents/skills`), for the work this starter invites:
  - **`fluid-design`:** sizing from a design frame. The starter's `fluid.config.json` and `fluid generate` / `fluid check` come from its CLI (`fluid-design-cli`).
  - **`scroll-animation`:** pinned scenes, scroll-driven CSS, view transitions and the arrival gate.
  - **`3d`:** models, GLB pipelines, Blender and scroll-linked 3D. Use it with `docs/engine-contract.md`.

  Where a skill and this spec, `DESIGN.md` or `ANIMATION.md` disagree, the spec and the repository win: for example, light DOM only, no React, Lenis off by default, OGL before Three.js for light scenes.
- **Internal skills, to write when the rebuild starts:** `add-case-study`, `translate-content`, `new-section-type`, `new-scene`, `engine-adapter`, `motion-house-style` and `release-checklist`. Until then, the recipes in `templates/2-astro-vanilla/AGENTS.md` cover these.

**CLI** (`scripts/`, run with `pnpm`)

| Command | What it does |
| --- | --- |
| `pnpm dev` | Local dev server, including `/_specimen`; runs in the background (`astro dev stop` ends it) |
| `pnpm work:new <id>` | Creates `content/works/<id>/` with `meta.json`, Hungarian and English files and media placeholders |
| `pnpm scene:new <id> --engine=<name>` | Creates a scene folder with the contract, `scene.json`, README and a registry entry |
| `pnpm media:push <file>` | Uploads to object storage under an immutable key and adds a manifest entry; prints the media id |
| `pnpm i18n:status` / `pnpm i18n:lock` | Lists missing and stale translations / records approved translations |
| `pnpm check` | Fast checks, no build: token drift and contrast, fluid sizes, content lint, schemas, references, structure parity, translations, ESLint, stylelint, guard, `astro check`, unit tests for `lib/` (about 5 s in the starter) |
| `pnpm build` | Tokens, then a clean static build into `dist/` |
| `pnpm test:site` | Tests the existing `dist/` and never builds: HTML validation, output scan, budgets, font coverage, then Playwright on `dist/` served like the host serves it (routes, links, language metadata, asset isolation, scenes, accessibility, CSP, the kit boundary) and screenshots |
| `pnpm verify` | `check --release`, then one `build`, then `test:site` on that exact output, then the fixture suite; stops at the first failing stage; nonzero on any release blocker (about one minute in the starter) |
| `pnpm test:fixtures [name]` | Runs each broken copy from `tests/fixtures/cases.ts` and expects its check to fail with its message |
| `pnpm budget` | The per-template weight report against `budgets.json` |
| `pnpm shots` | Screenshot comparison against committed baselines per template, language and width (reduced motion, so nothing animates) |
| `pnpm ci:local` | The whole pipeline: `verify`, Firefox and WebKit, Lighthouse CI, the `dist/` manifest. The `pre-push` hook runs it before `main` |
| `pnpm hosting` | Writes every host's config from `lib/hosting.ts` (`--check` in `pnpm check`) |
| `pnpm smoke <origin>` | Checks a running deployment against the hosting policy |
| `pnpm fonts:check` | Verifies Hungarian glyph coverage of all fonts |

**Tools besides the CLI:** Playwright for repeatable browser checks, Chrome DevTools (with its agent tooling) for traces and performance profiles, the Figma MCP for supplied frames, and the Astro docs MCP for version-specific questions. Permissions stay narrow; no agent needs production credentials for ordinary edits.

**What the site offers to outside agents**

- `llms.txt` at the root, listing pages per language.
- A Markdown version of each page at the same URL plus `.md`, generated from the same content files.
- Sitemaps per language.

**MCP:** only for systems outside the repository (Figma, analytics, GitHub, docs). The current Payload staging MCP is retired after migration.

**Agent workflow:**

1. One task per branch, branched from `dev`; parallel agents use separate git worktrees.
2. Make the change, then run `pnpm verify`.
3. Optionally deploy a host preview.
4. A person reviews and merges.
5. The push to `main` runs `pnpm ci:local` through the `pre-push` hook. Agents never skip it with `--no-verify`.

**Scaffolds** create items that fail `pnpm check` until their placeholders are filled (`"client": "todo"` is an unknown id). The example components in a new body are written as plain text, because the content lint treats any component in MDX as real.

**Pull-request template** (filled by the agent): what changed and why, affected languages, preview links per language, screenshots or the screenshot diff, check results, budget changes against `dev`, new dependencies and their removal path, and the human checks still outstanding.

## Human editing layer

People can read and edit every file directly, ask an agent in plain language, or use a self-hosted form editor; all three end in the same files and the same pull-request review.

- **Ask an agent:** the default for anyone. "Add the Aurora case study in both languages" becomes a pull request with a preview link.
- **Edit files directly:** content is readable Markdown and JSON; `ARCHITECTURE.md`, `DESIGN.md` and `AGENTS.md` explain where everything lives. A designer can correct a headline in a text editor with the local preview open.
- **Form editor:** Pages CMS (MIT), self-hosted on Cloudflare Workers with a small database for users and sessions only. `.pages.yml` exposes case-study and journal fields, page text fields, shared items and interface strings as forms. It has no setting to hide a body: an entry edits only the fields it lists, so leaving out a body field keeps MDX bodies away from the form. A collection over `content/works/<id>/<locale>.mdx` (one folder per item, one file per language) needs `view.node` and a filename template; the starter's `.pages.yml` lists the case-study files one by one until the editor trial settles this. Editors work on a content branch; saves are commits; a person merges. Pages CMS's MCP service is hosted-only, so agents keep using git.
- **What the form editor may touch:** frontmatter and JSON fields, and Markdown bodies. MDX bodies are edited only by agents and developers, because MDX runs code at build time. Layouts, components, elements, scenes, engines and tokens are code and go through agents or developers.
- **Visual tweaks by designers:** a browser visual editor (for example Cursor's) against the local dev server; the change lands as a normal pull request. An in-page local editor (Astro Dev Edit or Astro WYSIWYG) may be trialled on a clean branch: test a heading with an inline link, an image and alt-text change, and prose next to an embedded component; reject it if it touches unrelated fields. Such tools run only in local dev, and a CI check fails if editor code reaches `dist/`.

**Review roles:** a designer approves visual quality, a native speaker approves copy in each language, and engineering approves the release. One person may hold several roles, but each approval is explicit on the pull request.

Verify before launch: whether self-hosted Pages CMS 3.x can store media in R2 (the hosted Pro plan can). If not, editors upload through a small upload page that runs the same code as `pnpm media:push` and returns a media id.

## Build, CI/CD, environments and hosting

The release flow stays as it is today (feature branch → `dev` → staging → a person releases to `main`). What changes is that every change bound for `main` is built once and checked on the developer's machine, and the host deploys that commit.

**Toolchain**

- Node 24 LTS, pinned in `.nvmrc` and `package.json` `engines`. Astro 7.4 and later need at least Node 22.22, and the install docs now say 22.23.4; odd-numbered Node versions are unsupported. pnpm is pinned through `packageManager`; a committed lockfile. TypeScript strict for `schema/`, `lib/`, `src/` and `scripts/`. `elements/`, `motion/`, `scenes/` and `engines/` are JavaScript with JSDoc types, checked through `checkJs`. Node 24 runs the `.ts` scripts directly, so they import each other with `.ts` extensions and use only erasable syntax (`allowImportingTsExtensions`, `erasableSyntaxOnly`). TypeScript is pinned to 6.0, the newest that both `@astrojs/check` (^5 or ^6) and typescript-eslint (< 6.1) accept. `vite` is a direct dev dependency, at the version Astro resolves, only so the config can import its types.
- Astro pinned to an exact version (7.5.x at the start); upgraded once a year on a branch, gated by `pnpm shots`. Astro questions go to the Astro docs MCP and the repository's Astro skill, which was updated for 7.5. Model memory of Astro lags behind.
- Astro 7 behaviours the code relies on:
  - The Rust compiler rejects unclosed tags but passes invalid nesting (a `<div>` inside a `<p>`) through unchanged. `pnpm test:site` therefore validates the HTML in `dist/`.
  - Lightning CSS minification can drop vendor prefixes, so `vite.build.cssTarget` names the supported browsers.
  - `src/fetch.ts` is a reserved file name, and the config turns that feature off.
  - `astro dev` runs in the background and keeps running after the terminal command returns; stop it with `astro dev stop` (status and logs: `astro dev status`, `astro dev logs`).
  - Static analysis of `dist/` must accept template-literal imports (see the budget report).
- Client dependencies are limited to the engines and libraries listed in this spec; anything else over 10 KB brotli needs a decision record.

**Astro configuration (starting point)**

```ts
// astro.config.ts (the starter's, shortened)
import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import site from './content/site.json' with { type: 'json' };
import { speculationHash } from './lib/speculation.ts'; // sha256 of the exact rules string the layout writes

export default defineConfig({
  site: site.origin,                 // the real production origin; checked before release
  output: 'static',
  trailingSlash: 'always',           // decision 0005: one policy for Astro, routes, link checker and host
  prefetch: false,                   // speculation rules are written into the layout instead
  compressHTML: true,                // HTML-aware whitespace; Astro 7's default 'jsx' strips spaces between inline elements
  fetchFile: null,                   // static site: no request pipeline, so src/fetch.ts stays an ordinary name
  devToolbar: { enabled: false },
  // no i18n block: lib/routes.ts owns languages and URLs (see URLs and languages)
  security: {
    csp: {
      directives: ["default-src 'self'", "img-src 'self' data: <media origin>", "font-src 'self'",
                   "connect-src 'self' <media origin>", "object-src 'none'", "base-uri 'self'", "form-action 'self'"],
      scriptDirective: { hashes: [speculationHash] }, // typed as `sha256-${string}`
    },
  },
  // three faces per family (Design system, Fonts; decision 0012); latin first, because the fallback is sized from it
  fonts: [{ name: 'Inter Variable', cssVariable: '--font-inter', provider: fontProviders.local(),
            options: { variants: [
              { weight: '100 900', style: 'normal', src: ['@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'], unicodeRange: LATIN },
              { weight: '100 900', style: 'normal', src: ['@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2'], unicodeRange: LATIN_EXT },
              { weight: '100 900', style: 'normal', src: ['./src/assets/fonts/inter-hu-wght-normal.woff2'], unicodeRange: ['U+0150-0151', 'U+0170-0171'] },
            ] },
            fallbacks: ['system-ui', 'sans-serif'] },
          /* the display font the same way */],
  markdown: {
    processor: satteri({
      // quotes and dashes are typed in the source per language (Hungarian „…” and –); see the content rules
      features: { smartPunctuation: { quotes: false, dashes: false, ellipses: true } },
    }),
    syntaxHighlight: false,          // Shiki's inline styles conflict with the CSP; use Prism if code blocks are ever needed
  },
  integrations: [mdx(), localized404()],  // localized404: moves /<locale>/404/index.html to /<locale>/404.html
  vite: {
    plugins: [assetClasses()],      // writes .astro/asset-classes.json: which chunks are scene or engine code
    // Lightning CSS (Vite 8) drops prefixes these browsers don't need; keep it in step with Appendix A
    build: { cssTarget: ['chrome126', 'edge126', 'firefox128', 'safari18', 'ios18'] },
  },
});
```

No `<ClientRouter />` in the base layout and no framework integrations. The MDX integration is the only content integration.

- **`compressHTML: true` is deliberate.** Astro 7 defaults to `'jsx'`, which removes the whitespace between two inline elements on separate lines, so `<a>…</a>` on one line followed by `<span>…</span>` on the next renders with no space between them. In a text-heavy, bilingual site that bug is easy to ship and hard to spot in review. We revisit the setting at each annual upgrade.
- **The CSS target is an assumption to check.** It is Firefox 128 (the oldest ESR still supported), Safari and iOS 18, and the Chromium release that added cross-document view transitions. The inventory in phase 2 checks it against the current site's analytics.
- Package versions and config shapes were checked against the Astro 7.5 docs on 17 December 2026 and then built: the starter runs on Astro 7.5.2, `@astrojs/mdx` 8.2, `@astrojs/markdown-satteri` 0.5, Zod 4.6, Vite 8.4, GSAP 3.15.1, Lenis 1.3.31 and OGL 1.0.11.

**Build once, ship that output**

`pnpm verify` builds `dist/` once and runs every test against those files. The local pipeline records a SHA-256 manifest of that tested `dist/`.

- **Byte-identical release:** deploy the same `dist/` from the machine that tested it (`vercel deploy --prebuilt`, `cf deploy`, `netlify deploy --dir=dist`, rsync).
- **Connected repository:** the host builds the pushed commit again, with the same lockfile, Node version and commands. `pnpm smoke <origin>` then checks the deployed result against the hosting policy.

**CI runs locally** (decision record 0010)

There is no hosted CI. The checks are deterministic and need no secrets, so the developer's machine runs them, and guarding `main` guards production.

| When | What runs | Result |
| --- | --- | --- |
| Every commit (`pre-commit` hook) | Hosting-config drift, guard, content lint, content checks, ESLint, stylelint | Fast feedback; a failing commit is refused |
| Any time | `pnpm check` (seconds), `pnpm verify` (about two minutes) | The same checks the gate runs |
| A push that updates `main` (`pre-push` hook) | `pnpm ci:local`: `verify` (check in release mode, one build, `test:site`, fixtures) → the same build in Firefox and WebKit → Lighthouse CI (median of five) → the `dist/` manifest | The push is refused on any failure |
| After a deploy | `pnpm smoke <origin>` | Redirects, slash policy, a 404 per language, headers, caching, Markdown type, compression |
| Hotfix | Branch from `main`, fix, push through the same gate; merge `main` back into `dev` | Production fix |

`pnpm install` turns the hooks on (`prepare` sets `core.hooksPath`). `pre-push` runs only when the working tree is exactly the commit being pushed, so what is tested is what ships. `git push --no-verify` skips it, and is a deliberate act owned by whoever does it. A team that needs enforcement nobody can skip adds branch protection with a hosted runner that executes the same `pnpm ci:local`. Scheduled publishing, if needed, is a timed merge run by the same scripts.

**Screenshot baselines** are committed for the platform that runs the gate (`*-darwin.png`). A second platform writes its own on its first run (`--update-snapshots=missing`), and a person reviews them like any other diff.

**Rollback:** every production deployment stays available at the host (Vercel and Netlify keep each deployment; Cloudflare keeps versions; a VPS keeps the previous `dist/` directories). Rolling back redeploys an earlier one. Because media keys are immutable, it renders with the exact media it shipped with. The rollback is rehearsed before cutover (section 16).

**Hosting** (decision record 0007)

The output is static files, so the host is a per-project choice. One policy, `lib/hosting.ts`, says what every host must do:

- the root redirect (302 to the default language);
- the trailing-slash policy;
- a real 404 per language;
- security headers;
- immutable caching for hashed files and revalidation for everything else;
- the Markdown content type;
- compression.

`pnpm hosting` writes each host's configuration from it, and `pnpm check` fails when a file drifts (fixture `hosting-drift`).

| Target | Use it for | Deploy | Generated config | Verified |
| --- | --- | --- | --- | --- |
| Cloudflare Workers static assets | The studio site (recommended): media in R2 with EU jurisdiction, Stream, forms on Workers, cookie-less Web Analytics in one account | `cf deploy` (the Cloudflare CLI; Wrangler for older projects) | `wrangler.jsonc` (`not_found_handling: 404-page` serves the nearest `404.html`; `html_handling: force-trailing-slash`), `public/_headers`, `public/_redirects` | Config from Cloudflare's documented settings; run `pnpm smoke` after the first deploy |
| Vercel | The starter's demo; the most common default | Push to `main` (connected repository) or `vercel deploy --prebuilt` | `vercel.json` names the build; the build writes `.vercel/output/config.json` (Build Output API: headers → redirects → slash → files → 404 per language) | Preview and production pass `pnpm smoke` |
| Netlify | Teams already there | `netlify deploy --dir=dist --prod` | `netlify.toml` (404 per language), `public/_headers`, `public/_redirects` | Config from Netlify's documented settings; run `pnpm smoke` after the first deploy |
| A VPS with nginx or Caddy | Own servers, no platform account | Copy `dist/` to `/srv/site/dist` (rsync); keep earlier releases for rollback | `deploy/nginx.conf`, `deploy/Caddyfile` | Both pass `pnpm smoke` in Docker with the generated files |

- **Vercel serves only the root `404.html` by itself,** so `/en/missing/` showed the Hungarian page. Adding `routes` to `vercel.json` turned its `headers` and `redirects` off. Writing the Build Output API directly gives exact control.
- **On a VPS:**
  - TLS is Caddy's automatic certificates, or certbot in front of nginx.
  - nginx needs `add_header` repeated in every `location`, because a location's own headers replace the server's. The generator does this.
  - Brotli needs the `ngx_brotli` module; gzip works without it.
- **The local server, `scripts/serve.ts`, serves `dist/` by the same policy,** with brotli at quality 11. Without compression, local Lighthouse runs on the home page measured an LCP of 2.5 s against 1.9 s with it. That was a measurement artefact, not a site problem.
- **Moving host:** point the deploy at another target and run `pnpm smoke` there. Content, pages and the kit don't change.

**Headers and caching**

- **Content Security Policy:**
  - Astro generates it (`security.csp`), with script and style hashes that include the speculation rules, and the media origin listed. The starter needed no `'unsafe-inline'`: Astro hashed its own inline font CSS. A browser test listens for `securitypolicyviolation` on every page, including after a scene starts.
  - Astro writes it as a `<meta>` tag per page and applies it only in builds, not in `astro dev`, so CSP checks run in `pnpm test:site` against `dist/`.
  - **The tag must come first in `<head>`.** A policy set in a `<meta>` covers only what follows it, and Astro places its tag after the inline font styles and the speculation rules. A build hook (`site:csp-first` in `astro.config.ts`) moves it to directly after `<meta charset>`, and a test checks that order on every page.
  - `frame-ancestors` is ignored in a `<meta>` policy, so the hosting policy also sends `Content-Security-Policy: frame-ancestors 'none'` as a header. Browsers enforce both policies, and the header adds only that restriction.
  - If the client-routing option is chosen, the whole CSP becomes our own header instead (see page transitions).
- **Other headers:** HSTS, `Referrer-Policy`, `Permissions-Policy` (camera, microphone, geolocation off), `X-Content-Type-Options` and `X-Frame-Options`. The obsolete `interest-cohort` feature was removed, because Chrome logs an error for it, which costs a best-practices point.
- **Caching:** hashed assets (`/_astro/`) are cached for one year, immutable. HTML and unhashed files (`/iv/`, feeds, `llms.txt`) are revalidated on every request.

**Edge functions**

- Contact form: server-side validation, Cloudflare Turnstile against spam, email through a transactional provider; we store no form data. Secrets stay out of the client bundle. Success and failure are tested with a test recipient before cutover.
- Newsletter signup: forwards to the provider's API.

**Search:** a Pagefind index per language, built with the site; no server. Drafts are never indexed. (Not in the starter yet; add it with its own draft fixture when search is built.)

**Secrets** stay in the host's secret store and 1Password, as today; never in the repository, preview builds or source maps.

## Enforcement rules and decision records

The architecture holds because tooling rejects violations; documentation explains the reasons, but the checks are what agents and people actually meet. In the **Runs** column, *CI* means the local gate (`pnpm ci:local`), which the `pre-push` hook runs before anything reaches `main` (decision record 0010).

| Rule | Enforced by | Runs |
| --- | --- | --- |
| Astro APIs and `.astro` files only in `src/` and config; `schema/` and `lib/` free of Astro | ESLint `no-restricted-imports` with folder overrides | pre-commit, CI |
| The runtime kit works without Astro | `tests/boundary/standalone.html` in Playwright | CI |
| No client UI framework (no `client:*` directives, no React, Svelte or Vue integrations) outside the files (`island:`) and pages (`island-page:`) a decision record names | `scripts/guard.ts` scans source, `package.json` and the built pages | CI |
| `three`, `ogl`, `@rive-app/*`, `@splinetool/*` imported only inside `engines/` and `scenes/`; no static imports of `scenes/` or `engines/` anywhere else, including `.astro` scripts | ESLint `no-restricted-imports` (with `eslint-plugin-astro`) | pre-commit, CI |
| No `attachShadow()` in authored code | ESLint `no-restricted-syntax` | pre-commit, CI |
| No raw colours, spacing, font sizes or z-index outside `tokens/` | stylelint | pre-commit, CI |
| MDX uses only allow-listed components; no imports, exports, scripts or event handlers; no raw HTML in Markdown | content lint (`scripts/lint-content.ts`, independent of Astro's Markdown processor) | pre-commit, CI |
| Typographic quotes and dashes in prose; no straight double quotes or `--` | content lint | pre-commit, CI |
| Built pages are valid HTML (no invalid nesting the Rust compiler let through) | HTML validation of `dist/` in `pnpm test:site` | CI |
| Content matches schemas; every reference and media id resolves; slugs valid and unique | schema validation and `lib/refs.ts` | CI |
| Page language files have matching section structure | structure parity check | CI |
| No missing translations; no stale ones in releases | `pnpm i18n:status` | CI |
| Per-template JavaScript, CSS and image budgets | `scripts/budget.ts` on the build output | CI |
| Pages fetch no scene or engine code they don't use | asset-isolation test (Playwright request log on `dist/`) | CI |
| No drafts, editor code or source maps with private content in public output | output scan of `dist/` (`scripts/guard.ts --dist`) | CI |
| No Content Security Policy violations, including after a scene starts | Playwright `securitypolicyviolation` listener on every route | CI |
| Every font covers Hungarian and English typography | `pnpm fonts:check` (fontkit, by `unicode-range`) on `dist/` | CI |
| Theme colour pairs meet 4.5:1; no token name collisions | `scripts/tokens.ts --check` | pre-commit, CI |
| Fluid sizes match the token files; no viewport or container unit in a custom property without an `@supports` guard | `fluid check` | pre-commit, CI |
| Accessibility | axe via Playwright on every template | CI |
| Visual changes are intended | `pnpm shots`, diff reviewed by a person | CI |
| No media in git | guard blocks media types and files over 500 KB outside `tests/fixtures/` and screenshot baselines (`tests/**/*-snapshots/`) | pre-commit, CI |
| Every check fails on broken input | fixture suite (section 14) | CI |
| Host configs match the hosting policy (`lib/hosting.ts`) | `pnpm hosting --check` | pre-commit, CI |
| A release ships with the real origin | release-mode content check | CI |

**Decision records** live in `docs/decisions/NNNN-title.md` (context, decision, consequences). A new record is required for: a new engine, a client dependency over 10 KB brotli, any client framework, a change to the Astro boundary, a budget increase, a hosting change.

Initial records:

1. 0001: Astro as a replaceable build step.
2. 0002: Content as files in git; no CMS or database.
3. 0003: Light-DOM custom elements for behaviour.
4. 0004: Scenes by intent and the engine contract.
5. 0005: URL, language and trailing-slash scheme.
6. 0006: Page transition model.
7. 0007: Hosting.
8. 0008: Media storage with immutable keys.

## Test fixtures: proving the checks work

A check that never fails proves nothing. `tests/fixtures/cases.ts` describes each case as one small edit to a copy of the project (in `.fixtures-tmp/<case>/`, with `node_modules` linked), the narrowest command that must catch it, and the message it must print. `pnpm test:fixtures` runs them all; the starter has 32, and the whole suite takes under a minute including three builds.

**A fixture edits structure, not wording.** It finds its place by a component tag (`<Scene `), a frontmatter key, a
file the schema requires or a test's name, and copies an existing entry when it needs one of its own, rather than
searching for a sentence of sample copy. When the starter's content was replaced, thirteen fixtures had to be rewritten
because the case study, the component or the sentence they edited was gone; until then they tested the sample copy,
not the checks.

| Fixture | Must fail with |
| --- | --- |
| Hungarian interface string removed | missing translation, naming the key |
| Duplicate slug in one language; slug with a slash or `..` | slug error, naming both files |
| Broken media id in a case study | unresolved media id, naming the file |
| Section order differs between `hu.json` and `en.json` | structure parity error |
| Source file changed after `i18n:lock` | stale translation (warning on `dev`, failure in release mode) |
| `import` statement or unknown component in MDX; raw `<div>` in a Markdown body | content lint error, naming the file and line |
| Straight double quotes in a Hungarian body | content lint error suggesting „…” |
| A `<div>` inside a `<p>` in a section component | HTML validation error on the built page (html-validate reports it as `no-implicit-close` plus a stray `</p>`, the way a browser parses it) |
| `astro:content` imported in `lib/`; `three` imported in `elements/` | boundary lint error |
| Hex colour in a component stylesheet | stylelint error |
| A scene imported statically in a shared layout | boundary lint error; and, planted past the linter (used, not a bare import, which tree-shaking removes), an asset-isolation failure on the contact page and a budget failure naming it |
| Draft case study | absent from routes, sitemap, `llms.txt` and Markdown twins (Pagefind once search exists); a draft built into public output by mistake is named by the output scan |
| Unquoted `: ` in frontmatter | content lint error with the quoting advice, not a crash |
| Inline event handler on an allowed component | content lint error |
| A theme colour pair under 4.5:1 | token check error naming the pair |
| An image outside `tests/fixtures/`; a `client:*` directive | guard error |
| Raw font size in a component | stylelint error |
| Stale translation outside a release | passes with a warning (proves the release mode is what makes it fail) |
| A generated host config edited by hand (`public/_headers`) | hosting check error naming the file |
| A placeholder `origin` in `site.json` (`https://starter.example`) | release check error |
| A built page hydrating a framework island that no decision record names | output scan error naming the page |

And the behaviour tests that run on every build:

| Test | Pass condition |
| --- | --- |
| Every route plus the root and an unknown URL | Expected HTML and `lang` with JavaScript disabled; the root redirects; the unknown URL returns HTTP 404 |
| Add one navigation link | One definition and one label per language produce the correct localized link on every page |
| Switch language from a case study | The twin loads with reciprocal absolute alternates and a matching self-canonical URL |
| Case study opted out of English | No broken switcher, alternate link or sitemap entry |
| Block JavaScript, the scene request, or WebGL | Poster, text, controls and the contact path remain usable |
| Turn on reduced motion, then change it while a scene runs | No autoplay; running motion stops or switches to its still |
| Activate a scene and navigate back and forth ten times; remove and re-insert it ten times in one document | One canvas, a constant window listener count (read through the Chrome DevTools Protocol), no "too many WebGL contexts" warning |
| 320, 768, 1280 and 1920 px; 200% zoom; keyboard only | No sideways scrolling, no clipped translations; the skip link comes first; focus is always visible and never trapped |
| Every route | No Content Security Policy violation, also after a scene starts |
| The home page with motion allowed | The marquee's pause button stops its loop and boost, is remembered for the visit, and hides under reduced motion; statement words pass contrast in their starting state |
| Any deployment (`pnpm smoke <origin>`) | Root redirect, slash redirects, a 404 per language with HTTP 404, security and cache headers, the Markdown type, compression |

## The starter (`templates/2-astro-vanilla/`)

The starter is the system in miniature, built before any real client content moves.

**Since 21 December 2026 the starter's site explains the starter itself** (decision 0011, design in
`docs/dogfood/IA.md`): the complexity ladder from one HTML file to a full-stack framework as six case studies, how
it works, the benchmarks, and a contact page. Every number it prints comes from `content/shared/facts.json` (checked
against the build) or is measured in the reader's browser by `<site-meter>`. It adds six section types (`ledger`,
`figures`, `compare`, `multiply`, `ladder`, `path`) and a sixth scene (`stepping-stones`) to what is listed below;
the hero, the type and the logo are unchanged. The list below describes the first version, a fictional studio site
(the "Forma" identity project as the sample case study), and its pages and case studies were replaced.

**What it contains** (21 December 2026)

- **Pages in Hungarian and English:**
  - home, studio, the work index (the language switcher's target for opted-out case studies), three case studies (Forma, Soma, Tempo) and contact;
  - the root redirect and a 404 per language;
  - in development and preview builds only: `/_specimen`, the shader lab (`/lab/shaders`) and the 3D scroll benchmark page (`/lab/benchmarks/3d-scroll`);
  - Markdown twins, `llms.txt`, sitemaps and `robots.txt`.
- **Content:**
  - `site.json`, three case studies (`meta.json` + `hu.mdx` + `en.mdx`), four pages, shared nav, footer, CTAs and services, interface strings, a glossary and a media manifest;
  - one photographic look across all sample images, recorded in `docs/studio-studies.md`;
  - sample media from `tests/fixtures/media-store/` through a local storage driver, so the starter builds without cloud credentials; the R2 driver sits behind the same `media:push` interface.
- **Kit:**
  - DTCG tokens generating CSS and JS, sized by `fluid-design-cli` from the design frame (`fluid.config.json`);
  - two themes (paper, ink) and layered CSS with guarded modern values for older browsers;
  - the arrival gate with build-time split headings and CSS entrances;
  - the elements `site-reveal`, `site-scene`, `site-pin` and `site-marquee` (with a pause button), plus scroll effects in CSS;
  - the ticker, with Lenis available but off, and the reduced-motion switch.
- **Thirteen section types:** hero, text, photograph, featured work, work grid, CTA, contact, marquee, statement, scene, turntable, rail and gallery. Each motion section uses one technique, so a long page tests them together.
- **Five scenes on OGL,** 13.7–15.5 KB each once activated, against 108 KB for a minimal Three.js scene:
  - `ink-reveal`, `fluted-glass`, `halftone-print` and `dither-develop` (image passes);
  - `chair-turn`, a textured GLB model (Forma's lounge chair) turned by scroll in a pinned section.

  Scenes load with `load="visible"` or `load="interaction"`, and one plays at a time.
- **Checks:**
  - every check in sections 13 and 14, 31 fixtures, `pnpm verify` and `pnpm ci:local` behind the `pre-push` hook (decision record 0010);
  - Lighthouse CI and screenshot baselines.
- **Hosting:** one policy with generated configs for Cloudflare, Vercel, Netlify, nginx and Caddy, plus `pnpm smoke` (decision record 0007). The demo runs on Vercel.
- **Benchmark:** `bench/3d-scroll` builds the chair section in Next.js + React Three Fiber and compares it with the Astro version: transfer, JavaScript, first draw, frame pacing and Lighthouse.
- **Docs:** `AGENTS.md`, `DESIGN.md`, `ANIMATION.md`, `docs/ARCHITECTURE.md` (a condensed version of this spec), decision records 0001–0010, `docs/engine-contract.md` and the pull-request template.

**Acceptance (exit of phase 1)**

- `pnpm verify` passes on a clean checkout with Node 24 and no cloud credentials.
- Every fixture in section 14 fails with the expected message.
- `tests/boundary/standalone.html` mounts the scene with no Astro build.
- The contact page fetches 0 bytes of scene or engine code; the case study fetches none until its button is pressed.
- Budgets are green; the scene's activated weight is recorded in its README.
- The real-device scroll test has been run once on an iPhone and a mid-range Android phone.

**Acceptance status (21 December 2026)**

| Item | Status |
| --- | --- |
| `pnpm verify` on a clean checkout, Node 24, no credentials | Met: check in release mode, one build, `test:site` (225 browser tests and 28 screenshots), 31 fixtures |
| Every fixture fails with the expected message | Met: 31 of 31 |
| Standalone boundary page mounts the scene without a build | Met |
| Contact fetches 0 bytes of scene or engine code; case study none until pressed | Met, checked from the request log |
| Budgets green; scene weights recorded | Met: see section 9 and each `scenes/<id>/README.md` |
| Lighthouse | Met: performance 99–100, accessibility, best practices and SEO 100 on every template (Appendix A) |
| Real-device scroll test | iPhone: done by the owner, good. Mid-range Android: pending, results to be recorded here |
| Screenshot baselines | Met for macOS, the platform that runs the gate; other platforms add theirs on first run |
| Deployment step | Met: Vercel demo deployed from `main`; four targets generated and smoke-tested (decision record 0007) |
| English sample copy | Accepted as demo copy for internal use; locked with `pnpm i18n:lock` |

**Optional evidence pilot.** If the CEO wants studio-specific evidence on editing effort, build the same six pages as hand-written HTML too, with the same CSS, scene and host, and give both versions the same tasks: add a navigation link, correct a headline in both languages, break a translation on purpose, restore an earlier release. Record setup time separately, then time to make and review each change, errors caught before publishing, and bytes delivered. Proceed if review gets easier, the checks catch the planted errors, and rollback works.

## Migration from Payload

The migration runs in phases, each with an exit check; the current site stays live and untouched until the switch.

0. **Decisions.** The blocking open decisions are made; decision records 0001–0008 drafted.
   - Exit: direction, hosting, repository and trailing-slash policy approved.
1. **Starter.** Built in `templates/2-astro-vanilla/` as described in section 15.
   - Exit: the starter's acceptance list passes.
2. **Inventory and export.** First an immutable backup of the Payload database export and all media. Then an inventory: every live URL per language, SEO tags, existing redirects, social cards, form destinations, analytics and consent behaviour, third-party embeds, and who owns externally hosted assets. Then an idempotent script reads a read-only copy of production content through Payload's API, maps each collection and block type to the new schemas (Payload blocks become sections or allow-listed MDX components one to one), writes `meta.json` and per-language files, uploads media to R2 under immutable keys with manifest entries, and keeps every slug.
   - Exit: all content validates; item counts per collection and language match Payload; every inventoried URL maps to a new URL or a redirect.
3. **Templates and kit.** Layouts and section components rebuilt in `.astro`; current animations ported into elements and scenes; tokens extracted from the current design; `DESIGN.md` written from the current art direction.
   - Exit: every page type renders in both languages and passes `pnpm verify`.
4. **Parity.** `pnpm shots` compares every page and language against the current production site, and an agent iterates until they match. The redirects file maps every changed URL directly to its final target (no chains).
   - Exit: screenshot diffs approved, redirects tested, budgets green, real-device motion test passed.
5. **Cutover.** Rehearse restoring the previous deployment and its media before switching traffic. Freeze content edits briefly, re-run the export for the last changes, verify production canonical URLs, language links, redirects, representative media and the contact form, then a person approves the release. DNS moves to the new site; Payload stays read-only for 30 days while 404s, browser errors, form failures and field metrics are watched; on critical breakage, roll back to the last good artifact. Then Payload, MongoDB Atlas and the staging MCP are shut down; the backup is kept until the rollback window has passed.
   - Exit: no rise in 404s, form failures or field-metric regressions over the 30 days.

## Risks and how we handle them

Each main risk has a structural answer, not a promise to be careful.

| Risk | How we handle it |
| --- | --- |
| Astro changes direction: Cloudflare bought it in January 2026, and it shipped two major versions that year | Only one folder may use Astro, enforced by lint and proven by the standalone boundary test. We pin the version, upgrade once a year behind screenshot comparisons, and could replace it by rewriting `src/`, the loader and the image wiring. |
| "You rebuilt a CMS anyway" (Sanity's critique) | The structure is deliberate: typed content schemas, shared facts and text stored once, and an architecture document that explains it. |
| Colleagues who don't use git can't edit | A self-hosted form editor (Pages CMS) writes to the same files; anyone can also ask an agent in plain language. |
| Agent-written code drifts in quality | Lint rules enforce the boundaries. Every push to `main` runs schema, translation, budget, isolation, accessibility, screenshot and Lighthouse checks through the local gate; the fixture suite proves the checks still bite; a person merges. |
| Creative effects slow the site down | Scenes load by tier, never before first paint. A page over its budget fails the build, and the isolation test catches leaked engine code. |
| Scenes leak memory or loops across navigation | The scene contract requires abort signals, first-frame mounting and idempotent disposal; the ten-navigation test checks for growing canvases and loops. |
| A rendering library is abandoned or changes licence | Content names scenes, not libraries. Re-implementing a scene on another engine changes one folder; asset formats may need re-authoring. |
| A rollback brings back HTML that points at replaced media | Media keys are immutable and content-hashed; old keys stay for at least 90 days. |
| Payload features we lose: drafts, preview, scheduling | Drafts are branches; previews are host preview deployments (`vercel deploy`, `netlify deploy`, Cloudflare preview URLs); scheduled publishing is a timed merge. |

## Open decisions

Eleven decisions are needed; the first five are settled before phase 1. Hosting is settled for the starter (Vercel demo) and stays a per-project choice.

| Decision | Options | Recommendation | Needed before |
| --- | --- | --- | --- |
| Direction | Vanilla architecture with Astro as a build step; keep Next.js + Payload | Approve the vanilla architecture | Phase 1 |
| Hosting | Cloudflare, Vercel, Netlify or a VPS (all four generated from one policy; decision record 0007) | **Settled for the starter:** the demo runs on Vercel. For the studio site, Cloudflare: site, media, video and forms in one place, R2 with EU jurisdiction | Phase 2 cutover (the choice changes configuration only) |
| Repository | New repository; rebuild inside the current site repository | New repository; archive the current site repository after the switch | Phase 1 |
| Trailing slashes | Always; never | Match the current production site, checked in the inventory | Phase 1 |
| Evidence pilot | Starter only; starter plus a hand-written HTML twin | Starter only, unless the CEO asks for editing-effort evidence | Phase 1 |
| Source language for content | Hungarian; English | Whichever language new content is written in first | Phase 2 |
| Default language at `/` | `/hu/`; `/en/` | `/hu/` | Phase 2 |
| Single-language case studies | Allowed with an explicit opt-out; every case study in both languages | Allowed with an explicit opt-out | Phase 2 |
| Page transition model | Separate pages with view transitions; one continuous 3D scene with client routing (which loses Astro's CSP; see page transitions) | Separate pages, unless the creative concept needs a persistent scene | Phase 3 |
| Spline on core pages | Runtime embed; export to glTF for a Three.js scene | glTF export; runtime only on campaign pages | Phase 3 |
| Form editor at launch | Ship Pages CMS; agents and files only | Ship it only if someone outside the dev team edits content | Phase 4 |

**Smaller questions the starter opened** (settled by the phase named, without a decision record unless one changes a rule):

- Preloading only the `latin` subset of the display font on English pages (phase 3, if the Fonts API allows it per page).
- Image placeholders under the CSP: none, a dominant-colour class, or a tiny `data:` image (phase 3).
- The Pages CMS collection for one folder per case study (phase 4, during the editor trial).
- Pagefind and its draft fixture (when search is built).

## Appendix A: measurements and browser support

**Method.** Measured on 17 December 2026 in a cloud workspace. The test page was built three ways with identical text, CSS and a menu button. Lighthouse 13.9.0 ran in headless Chrome with simulated mobile throttling; figures are the median of three runs, served locally with gzip. Library sizes are esbuild bundles (minified, unused code removed) compressed with brotli at quality 11, plus the largest WebAssembly file each runtime downloads. These are lab figures on a small test page, not field data for the future site. From the starter on, Lighthouse uses five cold runs (section 9).

**Library sizes (brotli)**

| Library | Version | JavaScript | WebAssembly | Total |
| --- | --- | --- | --- | --- |
| Lenis | 1.3.31 | 5.5 KB | – | 5.5 KB |
| htmx (for comparison) | 2.0.11 | 16.1 KB | – | 16.1 KB |
| Alpine.js (for comparison) | 3.17.6 | 17.6 KB | – | 17.6 KB |
| GSAP core | 3.15.1 | 24.6 KB | – | 24.6 KB |
| GSAP + ScrollTrigger + SplitText | 3.15.1 | 42.6 KB | – | 42.6 KB |
| React + React DOM (for comparison; not used) | 19.3.1 | 58.0 KB | – | 58.0 KB |
| Three.js, minimal scene | r187 | 107.8 KB | – | 107.8 KB |
| Three.js, whole build | r187 | 152.1 KB | – | 152.1 KB |
| Three.js, whole WebGPU build | r187 | 241.0 KB | – | 241.0 KB |
| Rive, canvas-lite runtime | 2.60.0 | 57.0 KB | 298.9 KB | 355.9 KB |
| Rive, WebGL 2 runtime | 2.60.0 | 85.6 KB | 896.7 KB | 982.4 KB |
| Spline runtime | 2.0.256 | 953.7 KB | 806.4 KB | 1,760.2 KB |

Next.js framework JavaScript downloaded by the test page: 116,489 bytes brotli (114 KB), 459,862 bytes uncompressed (449 KB to parse).

**What example pages would download** (adding measured parts; not measurements of the future site)

| Page | Before first paint | Loaded later, only if scrolled near or activated | Before first paint if built with Next.js |
| --- | --- | --- | --- |
| Contact | 1.1 KB | nothing | 115 KB |
| Case study (GSAP + Lenis) | 49.2 KB | nothing, or a scene on click | 163 KB |
| Home with 3D hero (GSAP + Lenis + Three.js) | 49.2 KB | 108 KB | 163 KB |
| Services with Rive illustration (GSAP + Rive lite) | 43.7 KB | 356 KB | 157 KB |

**The starter's templates** (measured 21 December 2026, on the finished starter with thirteen section types and five scenes; brotli quality 11 from `dist/`; Lighthouse 13.9.0 through Lighthouse CI 0.18.0, simulated mobile, median of five runs, served by `scripts/serve.ts` with the hosting policy's compression and headers)

| Page | Template | JS before interaction | JS later | CSS | Fonts preloaded | First image | Perf. | FCP | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/hu/` | home | 5.6 KB | 44.8 KB | 8.5 KB | 47.2 KB | 50.3 KB | 99 | 0.91 s | 1.88 s | 12 ms | 0 |
| `/en/` | home | 5.6 KB | 44.8 KB | 8.5 KB | 47.2 KB | 50.3 KB | 100 | 0.90 s | 1.88 s | 15 ms | 0 |
| `/hu/munkak/forma-arculat/` | case study | 4.2 KB | 44.8 KB | 8.5 KB | 47.2 KB | 42.8 KB | 100 | 0.90 s | 1.28 s | 0 | 0 |
| `/hu/munkak/` | content | 1.7 KB | – | 8.5 KB | – | 42.8 KB | 100 | 0.90 s | 1.73 s | 0 | 0 |
| `/hu/kapcsolat/` | contact | 1 KB | – | 8.5 KB | – | – | 100 | 0.90 s | 0.90 s | 0 | 0.002 |
| `/hu/404.html` | 404 | 1 KB | – | 4.2 KB | – | – | – | – | – | – | – |

- Accessibility, best practices and SEO were 100 on every template.
- **"JS later"** is the shared motion runtime (GSAP and the ticker), reached by dynamic import once a motion section is near. Each scene adds 13.7–15.5 KB when it activates.
- **JavaScript before interaction fell from 29.9 KB to 5.6 KB on 17 December,** when GSAP moved behind that import.
- **The home LCP (1.88 s against the 2.0 s budget) is the 1600-pixel hero AVIF.** It is the tightest margin in the starter. A smaller first-screen image or a lower AVIF quality are the levers, if real content pushes it over.
- **Fonts are raw WOFF2 bytes** (already compressed): only the `latin` file of the variable Inter font.

These are lab figures with sample content. The rebuild re-measures with real content.

**Re-measured on the rebuilt starter site** (21 December 2026, later the same day: nineteen section types, six
scenes, the meter; same tools and server)

| Page | JS before interaction | CSS | First image | Perf. | FCP | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/hu/`, `/en/` (home) | 8.3 KB | 11.7 KB | 50.3 KB | 100 | 0.90 s | 1.58 s | 0 | 0 |
| case study with a scene (`vanilla-es-astro`) | 6.8 KB | – | – | 100 | 0.90 s | 0.90 s | 0 | 0 |
| Benchmarks (`meresek`) | 7.4 KB | – | – | 100 | 0.90 s | 0.90 s | 0 | 0 |
| other case studies | 1.6 KB | – | – | – | – | – | – | – |
| contact | 1 KB | – | – | 100 | 0.90 s | 0.90 s | 0 | 0 |

- Accessibility, best practices and SEO were 100 on every audited page. Six URLs are audited; a dash means not recorded.
- Each scene adds 13.8–15.5 KB when it activates; nothing loads before its poster has painted.
- **The first run of this site failed LCP on three pages** (2.03, 2.18 and 2.55 s). The fixes, none of which touched an
  image, are listed under "What decides the lab LCP" in the budgets section and in Appendix D.

**The first measurement** (17 December 2026, before the section library grew, with Fraunces preloaded in both subsets): JavaScript before interaction was 29.9 KB on home and 0 on contact; LCP 0.9–1.65 s; Lighthouse 100 on every template. That run used an uncompressed local server; re-measured with compression and five more motion sections, the figures above replace it.

**Browser support for the platform features this architecture relies on** (web-features 3.50.0; first supporting version)

| Feature | What we use it for | Status | Chrome | Firefox | Safari |
| --- | --- | --- | --- | --- | --- |
| Autonomous custom elements | Behaviour components, light DOM | Works everywhere | 54 | 63 | 10.1 |
| JavaScript modules | Scripts loaded per page | Works everywhere | 61 | 60 | 11 |
| Import maps | Build-free microsites using the kit | Works everywhere | 89 | 108 | 16.4 |
| CSS nesting | Readable component CSS | Works everywhere | 120 | 117 | 17.2 |
| Cascade layers | CSS order without specificity fights | Works everywhere | 99 | 97 | 15.4 |
| Container queries (size) | Components that fit any column | Works everywhere | 105 | 110 | 16 |
| @scope | Component styles without a build step | All browsers since 24 Mar 2026 | 143 | 146 | 26.4 |
| Registered custom properties | Animatable design tokens | All browsers since 9 Jul 2024 | 85 | 128 | 16.4 |
| View transitions | Animated state changes | All browsers since 14 Oct 2025 | 111 | 144 | 18 |
| Cross-document view transitions | Page-to-page transitions without JavaScript | All browsers since 8 Dec 2026 | 126 | 162 | 18.2 |
| Scroll-driven animations | Scroll effects without JavaScript | All browsers since 27 Oct 2026 | 115 | 159 | 26 |
| Popover | Menus and overlays | All browsers since 27 Jan 2025 | 116 | 125 | 17 |
| `<dialog>` | Modal windows | Works everywhere | 37 | 98 | 15.4 |
| Anchor positioning | Labels attached to elements | All browsers since 8 Dec 2026 | 157 | 162 | 27 |
| WebGL2 | 3D everywhere (fallback) | Works everywhere | 56 | 51 | 15 |
| WebGPU | Faster 3D where available | Not in all browsers | 144 | not yet | 26 |
| Offscreen canvas | Rendering off the main thread | Works everywhere | 69 | 105 | 16.4 |
| Speculation rules | Instant next-page loads | Not in all browsers | 109 | not yet | not yet |

Where support is missing, the site falls back: WebGPU scenes render with WebGL 2, and browsers without speculation rules load the next page normally.

**Supported floor.** The site targets Chrome and Edge 126, Firefox 128 and Safari 18 on desktop and iOS (`vite.build.cssTarget` in `astro.config.ts`). Below that floor we aim to keep content readable and controls usable down to [cascade layers](https://caniuse.com/css-cascade-layers) (Safari 15.4, Chrome 99, Firefox 97). Earlier browsers are out of scope. Chromium tests simulate missing features on the built site. They do not certify individual browser versions.

**Write a usable base first, then guard the whole enhancement.** Use a matching `@supports` or a size `@container` for container sizing. A declaration with `var()` can [fail after the cascade](https://www.w3.org/TR/css-variables-1/#invalid-variables), when earlier values are already gone. Minification can also remove duplicate declarations. The token generator emits sRGB before guarded OKLCH. Scroll effects keep their static layout until their feature and motion checks pass. Browsers that ignore the cross-document view transition opt-in navigate normally. Scenes link their abort signals directly when `AbortSignal.any` is missing.

### Outside references

The home page sets its own numbers next to these, so a visitor can tell whether a number is small. Each is a fact in `templates/2-astro-vanilla/content/shared/facts.json` that points here.

| Fact | Value | Source |
| --- | --- | --- |
| `web-median-js` | 646 KB of JavaScript on the median mobile page (compressed, as transferred) | [Web Almanac 2025, Page Weight](https://almanac.httparchive.org/en/2025/page-weight), July 2025 crawl |
| `web-median-page` | 2.56 MB for the median mobile home page, everything included | same chapter |
| `net-slow-mobile` | 1.6 Mbit/s down, 150 ms round trip: Lighthouse's default mobile connection ("Slow 4G") | [Lighthouse throttling](https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md) |
| `fcp-good` | 1.8 s or less is a good first contentful paint | [web.dev: First Contentful Paint](https://web.dev/articles/fcp) |

Download times on the home page are size ÷ speed only. They leave out the round trips, and the time a phone takes to run JavaScript, so a real load is slower for every row alike.

## Appendix B: verified library notes

Checked against current documentation on 17 December 2026 while writing this spec.

**Lenis driven by the shared ticker** (Lenis README and its official agent skill):

```js
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
const lenis = new Lenis({ autoRaf: false, syncTouch: false }); // the GSAP ticker drives it
lenis.on('scroll', ScrollTrigger.update);
const step = (time) => lenis.raf(time * 1000);                // GSAP ticks in seconds, Lenis wants ms
gsap.ticker.add(step);
gsap.ticker.lagSmoothing(0);                                   // no drift in scrubbed animations
// teardown: gsap.ticker.remove(step); lenis.destroy();
```

**Astro 7.5 changes that shaped this spec** (from the Astro docs MCP, the v6 and v7 upgrade guides and the 6.0–7.5 release posts):

- Markdown and MDX render with Sätteri by default. remark and rehype plugins need `@astrojs/markdown-remark` and `processor: unified()`.
  - Sätteri's smart punctuation is a set of on/off switches (`quotes`, `dashes`, `ellipses`) with no setting for which quotation marks to use. Hence typography typed in the source.
  - Raw HTML in Markdown is passed through unchanged by default. Hence the content-lint rule.
- `security.csp` is stable but not supported with `<ClientRouter />`; Shiki's inline styles are incompatible with it, and it is not applied in `astro dev`.
- `compressHTML` defaults to `'jsx'`.
- The Rust compiler is the only `.astro` compiler: unclosed tags are errors, and invalid nesting is passed through.
- Lightning CSS minification follows `vite.build.cssTarget`.
- `src/fetch.ts` is reserved unless `fetchFile` says otherwise.
- `import { z } from 'astro/zod'` is the Zod 4 import for code inside `src/`. `schema/` uses plain `zod`, as before.
- Since 6.3, SVG source images are not rasterized by the image pipeline. Logos and icons stay SVG, imported as components or files.

**Astro i18n, and why it is not configured:** `prefixDefaultLocale: true` puts every language under its prefix, but it also installs middleware that answers 404 for any route outside a locale prefix, even in `astro dev`; that is how the starter's `/_specimen` broke. `getRelativeLocaleUrl()` adds the language prefix but does not translate path segments, and the `fallback` option would serve another language's page for a missing one, which our translation policy forbids. Since `lib/routes.ts` already produces every URL, the starter leaves the `i18n` block out entirely.

**Verified while building the starter** (17 December 2026):

- `security.csp.scriptDirective.hashes` takes strings typed `` `sha256-${string}` ``, so the config computes the speculation-rules hash from the same string the layout writes (`lib/speculation.ts`).
- `fontProviders.npm({ remote: false })` reads fonts from installed packages; `<Font cssVariable="…" preload />` writes the `@font-face` CSS and preload links, and Astro hashes that inline CSS for the CSP.
- `fontProviders.local()` (used since decision 0012) takes `options.variants`: each with `weight`, `style`, `src` and `unicodeRange`. Its types want non-empty tuples (`[Variant, ...Variant[]]`, `[string, ...string[]]`), so arrays built with `.map` need a tuple type or `astro check` fails. Its faces carry no subset name, so `<Font preload={[{ subset }]}>` matches nothing; read the URL from `fontData['--font-…'][0].src[0].url` (`astro:assets`) and write the `<link rel="preload">` yourself. The fallback's `size-adjust` is measured from the first variant's file.
- `<Picture>` accepts either an imported image or a remote URL with `width` and `height`; TypeScript needs the two cases as separate branches.
- `astro dev` detaches and keeps running; `astro dev stop|status|logs` manage it.
- Vite emits dynamic imports as template literals (``import(`./chunk.js`)``).
- A build hook (`astro:build:done`) is the place to rename output files, such as moving `/<locale>/404/index.html` to `/<locale>/404.html`.
- Import maps don't read `package.json` `exports`; subpaths like `gsap/SplitText` must be mapped to a file.
- html-validate reports a `<div>` inside a `<p>` as `no-implicit-close`, because the parser closes the `<p>` first.
- typescript-eslint supports TypeScript below 6.1; `@astrojs/check` accepts ^5 or ^6.

## Appendix C: synthesis notes

**Base.** The Opus spec (`architecture-by-opus.md`) is kept in structure and substance: the recommendation and its measured evidence, the complexity ladder, the kit outside `src/` with a lint-enforced Astro boundary, DTCG tokens, light-DOM elements, the single ticker, the engine contract, the agent interface without a custom MCP, Pages CMS as the human fallback, the enforcement table, the release flow and the Payload migration.

**Folded in from the Astra spec** (`architecture-by-astra.md`, `recommendation-by-astra.md`):

| Change | Why it is better |
| --- | --- |
| Shared facts in `meta.json`, prose per language, one folder per item | The Opus model repeated year, client, services and cover in each language file, against its own "one place per fact" principle; the folder is also a translation key that cannot drift |
| Scenes named by creative intent, on top of engine adapters | Content no longer names a library; swapping an engine touches one folder |
| Scene lifecycle: abort signal, re-check after each await, mount resolves on first frame, context-loss recovery, live reduced-motion change, idempotent dispose, back-forward cache | Closes the leak and race conditions the Opus contract left implicit |
| Fourth loading tier: load on interaction | Heavy, optional scenes cost zero bytes until a visitor asks for them |
| Asset-isolation test and the no-barrel rule | Lazy imports alone don't guarantee isolation; bundler preloads and shared chunks can leak engine code |
| Escalation table (CSS → GSAP; native → Lenis; Canvas/OGL → Three; WebGL → WebGPU with evidence) | Opus defaulted to the 241 KB WebGPU build and site-wide Lenis on desktop; both now need evidence |
| Per-template JavaScript budgets, per-resource-type reporting, five-run Lighthouse with spread, field LCP/CLS, real-device frame tests | One 50 KB ceiling for every page was too loose for contact and too tight for GSAP + Lenis pages |
| Fixture suite of deliberately broken content, plus behaviour tests | Proves each check fails when it should |
| Build once, test that output, deploy that artifact | Removes the gap between what was tested and what shipped |
| Immutable content-hashed media keys and a rehearsed rollback | A rollback now restores the media too |
| Route logic in framework-free `lib/`, unit-tested | Shrinks what an Astro exit has to rewrite; the Opus `routes.ts` sat inside `src/` |
| Honest list of what leaving Astro costs, and a standalone boundary test | Replaces "rewrite `src/` and nothing else" with a claim CI can check |
| Slug safety, structure parity, explicit single-language opt-out, drafts excluded from every index | Specific failure modes the Opus rules did not cover |
| MDX allow-list enforced by lint; form editor limited to fields and Markdown | MDX runs code at build time; a documented list is not a boundary |
| `DESIGN.md` and the dev-only specimen page | Art direction agents can read, and one page where regressions show |
| Inventory phase, idempotent export, no redirect chains, freeze-and-rehearse cutover, form tests | Makes the migration recoverable |
| Pull-request template, worktrees per agent, explicit review roles | Makes review and parallel agent work repeatable |
| "The real cost is review, not typing" | A sharper answer to "Claude can edit 80 files" than the file count alone |
| Optional six-page evidence pilot | Studio-specific evidence on editing effort, if the CEO wants it |

**Corrected in the Opus base while merging**

- Opus used Astro's `reference()` inside `schema/`, which would have broken its own boundary; references are now plain ids checked in `lib/refs.ts`.
- Node 22 was in maintenance by December 2026; the toolchain now pins Node 24 LTS.
- "Engines excluded" in the JavaScript budget was ambiguous about GSAP and Lenis; they now count, and only scenes and engines load later.
- The trailing-slash policy and the 404 behaviour were unspecified; both are now explicit.
- The ClientRouter option now lives in a dedicated layout, never the base layout.
- Updated against the Astro 7.5 docs (17 December 2026):
  - the MDX allow-list and raw-HTML checks moved to a standalone content lint, because Sätteri replaced remark;
  - typography is typed in the source;
  - `compressHTML: true` is set explicitly;
  - the ClientRouter option is marked as giving up Astro's CSP;
  - an HTML-validation check, `cssTarget` and the `cf` CLI were added.

**Considered from Astra and not adopted**

| Idea | Why not |
| --- | --- |
| Everything inside `src/` (content, design, scenes) | It would bind the whole kit to Astro's folder and lose the build-free, rung-0 reuse |
| Optimized images and posters in git | Splits media across two places; immutable R2 keys give the same rollback guarantee without growing the repository |
| Click-to-activate as the default for every scene | Right for optional scenes; a studio home page often needs an ambient hero, so it is one tier of two |
| Gzip and decimal KB for budgets | Kept brotli KiB to match the measured evidence; one unit throughout |
| Lighthouse ≥ 90 as the site-wide target | Kept ≥ 95, relaxed to ≥ 90 only on templates with a first-screen scene |
| A language chooser at `/` | Kept the host redirect to `/hu/`; still an open decision |
| The plain-HTML comparison as a required gate | Opus already measured the runtime side; the editing-effort comparison is optional |
| Astro i18n `redirectToDefaultLocale` and Astro prefetch | The host redirect gives a real redirect; speculation rules prefetch without JavaScript |

## Appendix D: what building the starter changed

The starter in `templates/2-astro-vanilla/` was built from this spec on 17 December 2026, finished on 21 December 2026, and passes `pnpm ci:local`. Building it confirmed the architecture and corrected details. Every correction is now in the body of the spec; this list says where and why.

**Confirmed by measurement or by a failing-then-passing check**

- The output is as light as the hand-written test page promised: 0 KB of JavaScript on contact and 404, under 30 KB on the choreographed templates, Lighthouse 100 everywhere (Appendix A; on 21 December, with five more motion sections, 5.6 KB before interaction and 99–100).
- The Astro boundary holds: the kit runs from source in `tests/boundary/standalone.html`, and Astro imports outside `src/` fail the lint.
- Asset isolation works and is provable: the contact page fetches no scene code, the case study fetches none until its button is pressed, and a planted static import fails three checks.
- Every enforcement rule was shown to fail on broken input: 28 fixtures.
- The scene contract survives ten navigations and ten remounts with one canvas and a constant listener count, once the remount bug below was fixed.
- `compressHTML: true`, typed typography with Sätteri's quotes and dashes off, and Astro's generated CSP with a precomputed speculation-rules hash all work together; no `'unsafe-inline'` was needed.
- Light WebGL is cheap: the OGL scene is 13.2 KB activated.

**Corrected in the spec**

| Change | Section | Why |
| --- | --- | --- |
| No `i18n` block in the Astro config | Content (URLs), build (config), Appendix B | Its middleware returns 404 outside locale prefixes; `lib/routes.ts` already does the job |
| Localized 404 pages need a build hook | Content (URLs) | Astro writes `/<locale>/404/index.html`; hosts look for `/<locale>/404.html` |
| Runtime kit in JavaScript with JSDoc, not TypeScript | System overview, runtime, toolchain | A browser runs it from source only without a compile step; `checkJs` keeps it typed |
| Scripts in TypeScript run by Node 24 (`*.ts`, not `*.mjs`) | CLI, enforcement | One language for tooling; no build step |
| Own token generator instead of Style Dictionary | Design system | About 175 lines, no dependency, adds the contrast and collision checks |
| Specimen built on dev and preview builds, compared on previews | Design system | The draft both excluded it from production and put it in the production screenshot run |
| Screenshot baselines exempt from the no-media rule | Content (media), enforcement | Baselines are test data the comparison needs in git |
| Work index is a required page; its slug equals `segments.work` | Content (rules) | The language switcher needs a target for opted-out case studies |
| Quote YAML values containing `: ` | Content (rules), fixtures | A common authoring error that crashed the parser before the lint caught it |
| No placeholder field until placeholders work under the CSP | Content (media), open questions | Inline `style` attributes are blocked by the hashed CSP |
| Set-up restores initial state; state exposed as `data-*` | Runtime (elements) | `site-scene` stayed disabled after a remount |
| One-shot reveals use an IntersectionObserver, not scroll timelines | Runtime (motion) | Scroll-driven animations reverse when scrolling back |
| GSAP loads in the scene tier on scene pages without choreography | Runtime (motion) | The shared ticker is `gsap.ticker` |
| Isolation checked by lint, bundle graph and requests; bare side-effect imports are tree-shaken | Runtime (loading tiers), fixtures | Chunk names are not a reliable signal; the obvious fixture proved nothing |
| Budget parser accepts template-literal imports | Budgets | It reported 0 KB "later" everywhere until it did |
| Overflow checked at four widths | Accessibility, fixtures | 320 px alone missed a desktop-only overflow |
| Hungarian needs both font subsets preloaded (68 KB) (superseded on 21 December: only `latin` is preloaded; see below) | Design system (fonts) | ő and ű are in `latin-ext` |
| Structure parity compares against the source language | Content (rules) | Comparing pairs named the wrong file |
| Import maps list subpaths explicitly | System overview (boundary) | Browsers don't read `exports` |
| Entrance animations start hidden in CSS (scripting on, motion allowed) with a failsafe; elements set `data-ready` (superseded by **Arrival**) | Runtime (elements) | Split headings flashed as plain text, then rose: "the animation plays twice" |
| `site-reveal` hidden from the first paint; entrance elements wait for prerender activation (superseded by **Arrival**) | Runtime (elements) | On link navigation the reveal showed, hid and faded up again inside the view transition |
| Split headings use `hyphens: manual` | Runtime (elements) | Words in their own boxes can't hyphenate, so line breaks changed mid-load |
| Every layered stylesheet repeats the layer-order statement | Design system (CSS) | Bundling drops it; a component stylesheet loaded first became the lowest layer |
| View-transition opt-in inline in `<head>`, with a test requiring 12 of 12 transitions | Runtime (page transitions) | From the bundled stylesheet, Chrome ran 0 of 12 and Chromium 5 of 12 at random; entrances looked different on every click |
| **Arrival**: a classic gate script first in `<head>` decides how a page appears; CSS entrances written at build time run only after the view transition; two modes (`leave-enter`, `crossfade`); reveals never hide what was on screen | Runtime (arrival) | Every element animated once, yet the heading faded up underneath the transition's cross-fade on link navigations only: "it still animates twice". JavaScript entrances also dropped frames while the next page loaded |
| Prerendering is tested outside Playwright (`pnpm lab:prerender`) | Runtime (arrival), testing | Chrome turns prerendering off whenever DevTools is attached, whatever the flags |
| CSP `<meta>` moved to directly after the charset | Build (security) | Astro wrote it after inline styles and scripts, which a `<meta>` policy doesn't cover |
| Pages CMS: no "exclude body" option; folder-per-item collection still open | Human editing | Checked against the Pages CMS docs |
| Pagefind not in the starter | Build (search) | Not needed for the slice; its draft fixture waits for it |

**Changed when the starter was finished (21 December 2026)**

Findings from a full local pipeline run, Lighthouse served like a CDN, a review by Codex Astra, and deploys to Vercel, nginx and Caddy.

| Change | Section | Why |
| --- | --- | --- |
| CI runs locally: `pnpm ci:local` behind a `pre-push` hook; the GitHub Actions workflow was removed | Build (CI), decision record 0010 | Deterministic checks need no hosted runner; guarding `main` guards production without a CI budget |
| One hosting policy (`lib/hosting.ts`) generates Cloudflare, Vercel, Netlify, nginx and Caddy configs; `pnpm smoke` checks any deployment | Build (hosting), decision record 0007 | Hosting became a per-project choice; three hand-kept copies of the same headers had already drifted from the spec |
| Vercel deploys through the Build Output API | Build (hosting) | Vercel served the Hungarian 404 for English URLs, and `routes` in `vercel.json` disabled its `headers` and `redirects` |
| `vercel.json` carries no comment key; a unit test checks its keys | Build (hosting) | Vercel rejects keys its schema doesn't define: a `$comment` passed every local check and failed the first production build |
| The local server compresses and sends the policy's headers | Build (hosting), budgets | Uncompressed, Lighthouse simulated a 2.5 s home LCP that no host would serve. With brotli it measures 1.9 s |
| Only Inter's `latin` file is preloaded | Design system (fonts) | Both files (130 KB) competed with the LCP image. Without any preload the LCP was the same, and Hungarian CLS rose |
| Statement words start at 0.4 opacity, not 0.16 | Accessibility | Lighthouse (motion on) found 1.47:1 contrast in the starting state, which the reduced-motion axe run never sees. There is now a test for it |
| The marquee has a pause button (`aria-pressed`, its own label, remembered for the visit) | Accessibility | Auto-moving content longer than five seconds must be pausable (WCAG 2.2.2) |
| `Permissions-Policy` no longer lists `interest-cohort` | Build (headers) | Chrome logs an error for the retired feature, which costs a best-practices point |
| `frame-ancestors 'none'` is sent as a header | Build (headers) | It has no effect in a `<meta>` policy |
| Island approvals name files (`island:`) and pages (`island-page:`); the output scan rejects other hydrated pages | Complexity ladder, enforcement | One approval used to unlock every page (fixture `island-page`) |
| Release mode rejects a placeholder `origin` | Content (rules) | Canonical links, sitemaps and `llms.txt` pointed at `starter.example` (fixture `placeholder-origin`) |
| `site-scene` claims its loading state before awaiting arrival | Runtime (scenes) | Two triggers during the wait could mount two scenes |
| The ladder section shows how to move to Astro with islands, or to Next.js, without lock-in | Complexity ladder | So a move costs only what the table names |

**Learned while rebuilding the starter as its own demo site** (21 December 2026, decisions 0011 and 0012)

| Change | Section | Why |
| --- | --- | --- |
| Nothing in the first screen starts at exactly opacity 0; split words start at 0.01 | Runtime (arrival), budgets | At 0, Chrome once reported the heading's LCP after the cascade: two pages went from 0.9 to 2.2–2.6 s. 0.01 is painted, invisible and free |
| Lab LCP is about what starts before the largest paint, not only its size | Budgets | Lantern counts every request started before the observed LCP; the home LCP fell from about 2.0 to 1.58 s with the same image |
| A `visible` scene waits for its poster to paint | Runtime (scenes, loading tiers), engine contract | The hero scene's code started before its own poster had painted |
| One copy of a shared element script per page, through a script-only component | Runtime (elements) | Home loaded eight module scripts, several of them identical |
| A 2 KB font file for the source language's extra letters | Design system (fonts), decision 0012 | Hungarian pages fetched 120 KB of `latin-ext` for ő and ű |
| `latin` is declared before `latin-ext` | Design system (fonts) | Astro sizes the fallback from the first face: wrong order, CLS 0.14 |
| The font preload is written from `fontData` | Design system (fonts) | Local faces carry no subset name, so the subset preload matched nothing |
| De-emphasis uses the muted colour role, never opacity | Design system (CSS), accessibility | Questions at 0.55 opacity failed axe contrast |
| Anything content can lengthen wraps; replaced logos get a minimum width; the header grid has a column gap | Design system (CSS), accessibility | A fourth nav link collapsed the logo to 0 px at 320 px, and at 375 px the last link touched the language switch |
| Small targets are at least 24 × 24 px | Accessibility | The two-letter language link failed WCAG 2.5.8 |
| Fixtures edit structure, not sample sentences | Test fixtures | Replacing the content broke thirteen fixtures |
| Printed numbers are re-measured after every code change | Starter (decision 0011) | Waiting for the poster alone moved the home JavaScript from 8 to 8.1 KB; `check-facts --built` in `test:site` caught it |
| Local font provider options are non-empty tuples | Appendix B | `variants`, `src` and `unicodeRange` typed as plain arrays fail `astro check` |

**Still open:**

- the real-device motion test on a mid-range Android phone (the iPhone test was done by the owner);
- the first live deploys to Cloudflare and Netlify, each followed by `pnpm smoke`.

## Sources

- [Lee Robinson: Coding agents and complexity budgets](https://leerob.com/agents)
- [Sanity: "You should never build a CMS"](https://www.sanity.io/blog/you-should-never-build-a-cms)
- [Muratcan Koylan on X](https://x.com/muratcan/status/1999901017337745873)
- [Ronan Berder on X: Pages CMS 3.0](https://x.com/hunvreus/status/2126484760730173640)
- [Pages CMS documentation](https://pagescms.org/docs/) · [Pages CMS with Astro](https://pagescms.org/docs/integrations/astro/) · [Pages CMS MCP](https://pagescms.org/docs/mcp/)
- [Michael Aufreiter on X: Editable](https://x.com/_mql/status/2125285012664992246)
- [Cloudflare: Astro is joining Cloudflare](https://blog.cloudflare.com/astro-joins-cloudflare/)
- [Astro blog: releases](https://astro.build/blog/)
- [Astro: content collections](https://docs.astro.build/en/guides/content-collections/) · [internationalization](https://docs.astro.build/en/guides/internationalization/) · [routing](https://docs.astro.build/en/guides/routing/) · [MDX](https://docs.astro.build/en/guides/integrations-guide/mdx/) · [images](https://docs.astro.build/en/guides/images/) · [client-side scripts](https://docs.astro.build/en/guides/client-side-scripts/) · [building with AI](https://docs.astro.build/en/guides/build-with-ai/)
- [Astro Dev Edit](https://github.com/janjcwebtech/astro-dev-edit) · [Astro WYSIWYG](https://github.com/pbjorklund/astro-wysiwyg)
- [Google: localized versions of pages](https://developers.google.com/search/docs/specialty/international/localized-versions) · [site moves with URL changes](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
- [web.dev: Web Vitals](https://web.dev/articles/vitals) · [Lighthouse performance scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)
- [InfoQ: Firefox 159 enables scroll-driven animations](https://infoq.com/news/2026/12/firefox-159-scroll-animations)
- [Can I use: cross-document view transitions](https://caniuse.com/cross-document-view-transitions)
- [web-features dataset](https://github.com/web-platform-dx/web-features)
- [Lenis](https://github.com/darkroomengineering/lenis) · [GSAP matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia%28%29/)
- [Three.js: rendering on demand](https://threejs.org/manual/pages/rendering-on-demand.html) · [WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) · [disposing objects](https://threejs.org/manual/pages/how-to-dispose-of-objects.html) · [OGL](https://github.com/oframe/ogl)
- [Rive WASM runtime](https://github.com/rive-app/rive-wasm) · [Spline: exporting as code](https://docs.spline.design/exporting-your-scene/web/exporting-as-code) · [AarambhDevHub/animato](https://github.com/AarambhDevHub/animato)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Understanding 2.2.2 Pause, Stop, Hide](https://www.w3.org/WAI/WCAG20/Understanding/pause-stop-hide.html) · [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing)
- [Cloudflare Workers static assets: HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) · [build branches](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)
- [Google Labs: DESIGN.md](https://github.com/google-labs-code/design.md)
- [Codrops: 6G Studio portfolio](https://tympanus.net/codrops/2026/12/04/6g-studio-portfolio/)
