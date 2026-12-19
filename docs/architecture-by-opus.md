# Studio website: architecture spec

17 December 2026 · Tamas · Status: proposed, awaiting approval

This spec combines two documents: the CEO recommendation report ([Website architecture for the agentic era: recommendation](https://claude.ai/artifact/YQx9zbF7487ah1HY58oQ4h)) and the build spec ([Studio website: architecture and build spec](https://claude.ai/artifact/CxZ6R1zssUCV6YcBNnwrWg)). The first two sections give the decision and its reasons; the rest is the specification to build from.

**Contents**

1. [Recommendation](#recommendation)
2. [Why this architecture](#why-this-architecture)
3. [Goals, non-goals and principles](#goals-non-goals-and-principles)
4. [Choosing a setup: the complexity ladder](#choosing-a-setup-the-complexity-ladder)
5. [System overview](#system-overview)
6. [Content model, media and multilingual](#content-model-media-and-multilingual)
7. [Design system](#design-system)
8. [Runtime: elements, motion and engines](#runtime-elements-motion-and-engines)
9. [Performance and accessibility budgets](#performance-and-accessibility-budgets)
10. [Agent interface](#agent-interface)
11. [Human editing layer](#human-editing-layer)
12. [Build, CI/CD, environments and hosting](#build-cicd-environments-and-hosting)
13. [Enforcement rules and decision records](#enforcement-rules-and-decision-records)
14. [Migration from Payload](#migration-from-payload)
15. [Risks and how we handle them](#risks-and-how-we-handle-them)
16. [Open decisions](#open-decisions)
17. [Appendix: measurements and browser support](#appendix-measurements-and-browser-support)
18. [Sources](#sources)

## Recommendation

Build the new client site as a documented vanilla architecture, with Astro used only as a replaceable build step. Visitors get plain HTML, CSS and JavaScript. Content lives as Markdown and JSON files in git, coding agents edit it directly, and Payload, MongoDB Atlas and the CMS layer go away.

- **In the browser:** no framework, no React, no hydration. A page loads its HTML plus only the CSS and scripts it uses.
- **At build time:** Astro assembles languages, shared layouts, images and fonts into those HTML files. Only one folder depends on it, so it can be swapped out without touching content, design tokens or animation code.
- **For editing:** agents work in the repository through pull requests; colleagues who don't use git get a simple form editor that writes to the same files.

This is the single-.html-file idea made production-grade: visitors still receive plain .html, but it is generated from shared, reusable parts instead of copied by hand into every page and language.

## Why this architecture

Coding agents have made CMS and framework layers more expensive than the code they were meant to hide. Content an agent can search, edit and review as files is cheaper to change than content locked in a database behind an admin panel.

- **Cursor (December 2025):** Lee Robinson moved cursor.com off its headless CMS to code and Markdown in three days for $260.32 in tokens (344 agent requests), removing about 322,000 lines. The CMS's asset CDN had cost $56,848 since September.
- **Smaller teams follow:** Muratcan Koylan replaced WordPress with static HTML/JS and git-first publishing in about half a day.
- **The editing gap is closing:** git-backed editors such as Pages CMS give non-technical people forms over the same files, with every save becoming a commit.
- **The browser caught up:** CSS scroll-driven animations work in every major browser since 27 October 2026, and cross-document view transitions since 8 December 2026. Effects that needed JavaScript libraries now need CSS alone.

The fair counter-argument comes from Sanity, the CMS Cursor left: a team that drops its CMS rebuilds one anyway, spread across scripts and GitHub. Our answer is to make that structure deliberate and documented (typed schemas, shared text stored once, an architecture document), not to avoid it.

**Options compared**

| | Next.js + headless CMS (today) | Hand-written .html files | Vanilla architecture + Astro build step (recommended) |
| --- | --- | --- | --- |
| What visitors download | React runtime and page data on every page | Only that page's HTML, CSS and scripts | Only that page's HTML, CSS and scripts |
| Editing by agents | Code yes; content locked in the CMS database | Yes, but every change repeats across copies | Yes; content and code are files, one place per change |
| Two languages (HU/EN) | Framework routing; one CMS entry per language | Every page copied by hand per language | Pages built per language from one route table; a missing translation fails the build |
| Reusable parts (header, case-study layout, sections) | React components | Copy-paste or home-made include scripts | Components turned into plain HTML at build time |
| Images, fonts, SEO (hreflang, sitemaps), security headers | Built in | By hand or with our own scripts | Built in |
| Creative engines (GSAP, Three.js, Rive, Spline) | Work, inside React's lifecycle | Work; loading discipline by hand | Plain JavaScript, loaded per section only when it scrolls near |
| Running costs | CMS, database and app hosting | Static hosting | Static hosting plus media storage |
| Lock-in | High: CMS data model and framework | None, but we own every line of tooling | Low: one folder depends on Astro |
| Main risk | CMS and framework churn | Home-made build tooling nobody else knows | Astro ships major versions often; we pin it and upgrade once a year |

**Measured: the same page built three ways.** One case-study page (same text, CSS and menu button) was built as hand-written HTML, with Astro 7.5.2 and with Next.js 16.5.3 (React 19.3.1, static export), then tested with Lighthouse 13.9 on simulated mobile, median of three runs.

| Build | JavaScript downloaded | Total downloaded | Requests | Lighthouse performance | Total Blocking Time | Largest Contentful Paint |
| --- | --- | --- | --- | --- | --- | --- |
| Hand-written .html | 0 KB | 3.3 KB | 3 | 100 | 23 ms | 0.76 s |
| Astro (recommended build step) | 0 KB | 2.6 KB | 2 | 100 | 6 ms | 0.63 s |
| Next.js | 136 KB | 143 KB | 9 | 97 | 185 ms | 0.77 s |

On a page this small all three are fast. The difference is that Next.js ships framework JavaScript (114 KB brotli, 449 KB to parse) before any of our own code runs, on every page, while the Astro build is as light as the hand-written file and even inlines the small CSS and script to save requests.

**Where single .html files work and where they break.** They are the right tool for Claude artifacts, prototypes, pitch microsites and one-language landing pages, and we keep that mode: in this architecture such pages load the same shared kit (tokens, elements, engines) without a build step. They stop scaling once a site has two languages, dozens of case studies and shared parts. With 30 case studies and 10 core pages in Hungarian and English, the site is 80 HTML files, each with its own copy of the header, navigation, footer, meta tags and language links; one navigation change becomes 80 edits. A production site also needs image variants, Hungarian-safe font subsets, hreflang and sitemaps, a content security policy, per-section engine loading and checks for broken links and missing translations, which a single file does not do.

## Goals, non-goals and principles

The site ships plain HTML, CSS and JavaScript built from files in git; agents are the primary editors, humans can read and edit every file, and Astro is a build step that one folder depends on.

**Goals**

- Rebuild the studio site in Hungarian and English with no CMS or database; content is Markdown and JSON in the repository.
- Ship zero framework JavaScript. Each page loads only the CSS and scripts it uses.
- Support high-end motion and 3D (GSAP, Lenis, Three.js, Rive, Spline) behind one swappable engine contract.
- Make every change an agent-editable file, reviewed as a pull request with a preview link.
- Keep the build tool replaceable: rewriting `src/` must be enough to leave Astro.
- Keep today’s release flow: branch from `dev`, pull request into `dev`, staging, a person releases to `main`.

**Non-goals**

- No client UI framework (React, Svelte or Vue islands) without a decision record.
- No runtime CMS or content database.
- No custom MCP server that wraps our own files; agents use git and the CLI.
- No server rendering beyond small edge functions (forms, newsletter).
- No logged-in areas or web-app features.

**Principles**

1. Platform first, library second, framework last.
2. Files are the source of truth. The site, the form editor and agents all read and write the same files.
3. One place per fact: shared text, tokens and media metadata are stored once and referenced.
4. Thin compiler: only `src/` may use Astro.
5. Rules are enforced by tooling and explained in docs (`ARCHITECTURE.md`, decision records).
6. Budgets are build failures, not guidelines.
7. Progressive enhancement: content reads without JavaScript, motion is an enhancement, and reduced-motion settings are respected.

## Choosing a setup: the complexity ladder

Start on the lowest rung that covers the job and climb only when a named need forces it. This website is rung 2, and the same kit (tokens, elements, motion, engines) serves rungs 0 to 3 for other studio projects. Each rung adds capability and a permanent cost: more code for people and agents to read, upgrade and get wrong.

**Which rung? Ask from the top; the first yes decides.**

1. Public pages plus a logged-in app with server-side data and changes? → rung 5
2. An app behind a login, where search engines don't matter? → rung 4
3. A few components with complex state, or real framework components to show? → rung 3
4. Several languages, or many pages of the same kind? → rung 2
5. npm packages, TypeScript, heavy WebGL, or a few pages that share parts? → rung 1
6. None of these → rung 0

| Rung | Setup | What it adds | Framework JavaScript sent | Use it when | In this repository |
| --- | --- | --- | --- | --- | --- |
| 0 | One .html file | Nothing; libraries from a CDN if needed | None | Prototype, report, one-page campaign in one language | Build-free pages load `tokens.css`, `elements/` and `engines/` through an import map |
| 1 | HTML + Vite | npm packages, TypeScript, bundling, hashed assets | None | npm packages, TypeScript, heavy WebGL, or a few pages sharing parts | Not used here; experiments live in a separate Vite project that imports the kit |
| 2 | Vanilla + Astro | Content files, languages, shared layouts, images, fonts, SEO, per-page loading | None (0 KB measured) | Many pages of the same kind, several languages, content edited by others | This site |
| 3 | Astro + framework islands | React, Svelte or Solid components, hydrated only where used | React + React DOM, 58 KB brotli, only on pages with islands | A component with complex state, or real framework components to show | Allowed per page with a decision record; hydrate with `client:visible` or `client:idle` only; never in shared layouts |
| 4 | Framework app + Vite | Client routing and state for an app behind a login | The framework on every screen, plus the app | An app behind a login where search engines don't matter | Out of scope; a separate project on its own subdomain |
| 5 | Full-stack framework (Next.js, React Router, SvelteKit, Nuxt, TanStack Start; Go + templ + htmx when the logic already lives in Go) | Server rendering per request, auth, database, server-side changes | Framework and router on every page (Next.js: 114 KB brotli on our test page) | Public pages plus a logged-in app with server-side data | Out of scope; a separate project |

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

- Climb only when a named need forces it, and record that need in a decision record. `scripts/guard.mjs` allows framework islands only on pages listed in a decision record.
- Not reasons to climb: animations and scroll effects, 3D and WebGL, page transitions, a contact or newsletter form, site search, carousels, tabs and modals, dark mode, or "we might need it later". CSS, custom elements, small libraries and edge functions cover these on every rung.
- Rungs combine: a product can run its marketing site on rung 2 and its app on rung 4 or 5 under the same domain.
- A CMS is a separate decision. It earns its place when many non-technical people edit daily, when content feeds several apps or channels, or when approvals and audit trails are required.

## System overview

Everything editable lives as files in one repository; a CI build turns them into static pages per language, and only `src/` knows about Astro.

```mermaid
flowchart TB
  subgraph editors["Who edits"]
    A["Coding agents<br/>git + pnpm CLI"]
    F["Form editor<br/>Pages CMS, self-hosted"]
    P["Designers and developers<br/>editor, visual tweaks"]
  end
  subgraph repo["Repository: the single source of truth"]
    direction LR
    C["Sources<br/>content/ Markdown + JSON per language<br/>schema/ Zod · tokens/ DTCG<br/>media.json manifest"]
    K["Runtime kit, no framework<br/>styles/ layered CSS · elements/ custom elements<br/>motion/ one ticker · engines/ adapters"]
    S["src/: the only Astro code<br/>pages per language · layouts · section templates<br/>replaceable by rewriting this folder"]
  end
  CI["Every pull request: build and checks<br/>schemas · translations · page budgets · accessibility · links · screenshot diff<br/>a person reviews the preview and merges"]
  O["Output: static HTML, CSS and JS per page and language<br/>heavy engines load near their section, never before first paint"]
  D["Delivery: static hosting (Cloudflare or Vercel)<br/>media in R2 (EU) · video streaming · edge functions for forms"]
  A --> repo
  F --> repo
  P --> repo
  C --> S
  K --> S
  repo --> CI --> O --> D
```

If the diagram does not render, read it top to bottom: editors change files in the repository; Astro in `src/` reads the sources and uses the kit; every pull request is built and checked; the output is static files per page and language; hosting serves them with media and two small edge functions.

Agents, the form editor and people all change the same files; nothing reaches the site without passing the pull-request checks.

**Repository layout**

```
content/      Markdown + JSON per language (agents, people and Pages CMS edit here)
  works/hu/*.mdx, works/en/*.mdx
  pages/hu/*.json, pages/en/*.json   page compositions (sections in order)
  shared/*.json                      services, clients, team, CTAs, legal: stored once
  i18n/hu.json, i18n/en.json         interface strings
  media.json                         media manifest (ids, sizes, alt text per language)
schema/       Zod schemas in plain TypeScript, importable without Astro
tokens/       *.tokens.json (DTCG 2025.10) → generates styles/tokens.css and motion/tokens.js
styles/       reset.css, base.css, utilities.css; @layer order declared once
elements/     light-DOM custom elements, one file each, attribute APIs
engines/      registry.js + one adapter folder per engine (three, rive, spline, ...)
motion/       ticker.js (the one loop), easings, reduced-motion switch, Lenis setup
src/          the ONLY Astro-aware folder
  pages/        [locale]/[...path].astro, generated from the route table
  layouts/      Base.astro, CaseStudy.astro
  components/   *.astro sections; each imports its own element and CSS
  routes.ts     route table: page keys → localized paths
  content.config.ts  collections pointing at content/ and schema/
scripts/      CLI used by people, agents and CI
public/       favicons, robots.txt, llms.txt
docs/         ARCHITECTURE.md, decisions/NNNN-*.md, engine-contract.md
AGENTS.md
```

**The Astro boundary**

- Only `src/`, `astro.config.mjs` and `content.config.ts` may import `astro:*` or `.astro` files. A lint rule (`no-restricted-imports` with folder overrides) fails the build anywhere else.
- `elements/`, `engines/`, `motion/`, `styles/`, `tokens/`, `schema/` and `content/` must work without Astro. A build-free microsite can import them directly through an import map.
- `.astro` files hold markup and data mapping only. Behaviour lives in `elements/`, styling decisions in tokens.
- Leaving Astro means rewriting `src/` (templates and the route table) and nothing else.

## Content model, media and multilingual

Long-form content is one file per language, short shared content is one file with both languages, and every item is validated by a Zod schema at build time.

**Collections**

| Collection | Location | Format | Languages | Key fields |
| --- | --- | --- | --- | --- |
| Case studies | `content/works/{hu,en}/` | MDX | one file per language | `translationKey`, `slug`, `title`, `summary`, `client` (ref), `services` (refs), `year`, `cover` (media id), `hero` (engine, src, poster), `featured`, `order`, `draft`, `seo`, `sourceHash` |
| Pages | `content/pages/{hu,en}/` | JSON | one file per language | `key` (route key), `title`, `seo`, `sections[]` (type + props, in order) |
| Journal posts | `content/journal/{hu,en}/` | Markdown | one file per language | same pattern as case studies |
| Shared items | `content/shared/` | JSON | both in one file (`{hu, en}` fields) | services, clients, team, CTAs, legal text; each has an `id` |
| Navigation and footer | `content/shared/nav.json`, `footer.json` | JSON | both in one file | route keys, not URLs |
| Interface strings | `content/i18n/{hu,en}.json` | JSON | one file per language | identical key sets, checked in CI |
| Media manifest | `content/media.json` | JSON | alt text per language | `id`, `key` (storage path), `kind`, `width`, `height`, `focal`, `lqip`, `alt {hu, en}`, `credit`, `streamId` |

**Rules**

- Shared text is stored once and referenced by `id` (`reference()` in the schema). A page never copies a service description or a CTA.
- Pages are compositions: `sections[]` lists section components by `type` with their props. Adding a section type means a schema entry, an `.astro` component and a line in `AGENTS.md`.
- MDX is allowed only in case studies and journal posts, with a short, documented list of embeddable components (gallery, video, engine stage, quote).
- Drafts: `draft: true` items build only on preview deployments.

**URLs and languages**

- Every URL has a language prefix: `/hu/...` and `/en/...`. The root `/` redirects to `/hu/` through the host’s redirect file. There is no automatic redirect based on browser language.
- `src/routes.ts` maps route keys to localized paths (`work` → `/hu/munkak`, `/en/work`). Navigation, links and the language switcher use route keys, never hard-coded URLs.
- Case-study paths come from each file’s `slug`. Language twins share a `translationKey`, which generates `hreflang` alternates, `x-default` and per-language sitemaps.
- Every page sets `lang`, and CSS uses `:lang(hu)` for hyphenation rules.

**Translation workflow**

1. Each item has a source language. A translation stores `sourceHash`, the hash of the source file it was made from.
2. `pnpm i18n:status` lists missing translations and stale ones whose source changed since.
3. An agent translates in a pull request using the `translate-content` skill; a person approves; `pnpm i18n:lock` records the new hash.
4. CI fails on a missing translation and on stale translations in a release to `main`. Pages never fall back silently to the other language.

**Media**

- Media never goes in git. `pnpm media:push <file>` uploads the original to object storage (R2, EU jurisdiction) and adds a manifest entry with its size, focal point, placeholder and empty alt fields to fill.
- Images: the build generates AVIF and WebP variants at set widths from the originals; components request images by media id and intended display width.
- Video: a streaming service (Cloudflare Stream or Mux) with adaptive bitrate; the manifest stores the stream id and poster image.
- Engine assets (`.glb`, `.riv`, `.splinecode`, KTX2 textures) live in storage under `engines/`, compressed (Meshopt or Draco for meshes, KTX2 for textures) and referenced by media id.

## Design system

Design tokens in DTCG JSON are the one source for colour, space, type and motion; CSS and JavaScript read generated files, and raw values outside tokens fail the lint.

**Tokens**

- Format: DTCG 2025.10 JSON in `tokens/`, three tiers: primitives (palette, space scale, type scale, radius, durations, easings), semantic (`surface`, `text`, `accent`, `border`, `focus`), and component tokens only where a component needs them.
- Build: Style Dictionary (or Terrazzo) generates `styles/tokens.css` (custom properties inside `@layer tokens`) and `motion/tokens.js` (durations and easings for GSAP), so CSS and animation share one timing language.
- Figma: designers edit the same token files through Figma variables import/export; the JSON in git wins on conflict.
- Naming: `--color-surface-default`, `--space-4`, `--step-2` (type), `--ease-out-expo`, `--duration-md`.
- Fluid type and spacing use `clamp()` scales generated from tokens. Custom properties that animate are registered with `@property` so they transition smoothly.

**CSS architecture**

- Layer order is declared once in `styles/base.css`: `@layer reset, tokens, base, layout, components, utilities, overrides;`.
- Component styles live in the component (a scoped `<style>` in its `.astro` file, or `@scope` in a plain CSS file for build-free use), so each page loads only the CSS of the components it renders.
- Components respond to their container (container queries), not the viewport, so they work in any column.
- Logical properties (`margin-inline`, `padding-block`) throughout; Hungarian headlines get `hyphens: auto` via `:lang(hu)`.
- `base.css` handles `prefers-reduced-motion`, `prefers-contrast` and visible focus styles for the whole site.
- Lint: stylelint blocks hex colours, raw pixel spacing, raw font sizes and raw z-index values outside `tokens/`; `!important` only in the `overrides` layer.
- Budget: the CSS every page loads (reset, tokens, base) stays under 10 KB brotli.

**Fonts**

- Self-hosted through Astro’s Fonts API, which downloads, subsets and preloads fonts and generates fallback metrics to avoid layout shift.
- Subsets: Latin plus Latin Extended-A. `pnpm fonts:check` fails if a font lacks ő, Ő, ű or Ű; display typefaces are checked before the design is signed off.
- Only the headline font is preloaded, and only on pages whose first screen uses it.

## Runtime: elements, motion and engines

Behaviour is plain JavaScript in light-DOM custom elements, all motion runs on one loop, and every rendering engine sits behind the same adapter so it can be swapped by changing one attribute.

**Custom elements**

- One file per element in `elements/`, prefixed `site-` (`site-reveal`, `site-split`, `site-magnetic`, `site-marquee`, `site-video`, `site-engine`).
- Light DOM only, no Shadow DOM: global and component CSS apply, and agents and crawlers see the content.
- Progressive enhancement: the content is in the HTML; the element only adds behaviour.
- Configured through attributes (`data-*`), documented in a header comment: attributes, events, dependencies, reduced-motion behaviour.
- Set up in `connectedCallback`, torn down in `disconnectedCallback` (listeners, observers, GSAP contexts, engines). Required, because client-side routing may remove and re-add elements.
- Imported only by the `.astro` component that renders it, so a page loads an element’s script only if it uses it. Guideline: under 150 lines per element.

**Motion**

- `motion/ticker.js` is the one animation loop, built on `gsap.ticker`. Lenis and engines that accept an external loop subscribe to it; nothing else calls `requestAnimationFrame` directly.
- CSS first: scroll-driven animations (`animation-timeline: view()`) for reveals, progress bars and simple parallax; they now work in all major browsers. GSAP for choreography: timelines, pinning, SplitText, Flip.
- Lenis only on desktop pointer devices (`syncTouch: false`), only where weighted scrolling is part of the concept.
- `motion/reduced.js` exposes the reduced-motion state and updates on change; GSAP setups go through `gsap.matchMedia()`. Reduced motion means no smoothing, no parallax and no autoplaying engines; content stays fully visible.
- Easings and durations come from `motion/tokens.js`, generated from design tokens.
- The official GSAP agent skills are installed in the repository so agents write current GSAP.

**Engine contract**

```ts
// engines/registry.js: each entry becomes its own lazily loaded file
export const engines = {
  three:  () => import('./three/adapter.js'),
  rive:   () => import('./rive/adapter.js'),
  spline: () => import('./spline/adapter.js'),
};

// docs/engine-contract.md: every adapter implements this
interface EngineAdapter {
  mount(host: HTMLElement, opts: {
    src: string; canvas: HTMLCanvasElement; ticker: Ticker;
    reducedMotion: boolean; maxDpr: number;
  }): Promise<EngineInstance>;
}
interface EngineInstance {
  play(): void; pause(): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;   // frees GPU memory, listeners, workers
}
```

`<site-engine engine="rive" src="media:hero-loop" poster="media:hero-poster">` behaves the same for every engine:

1. The poster image is in the HTML, so the first paint never waits for an engine.
2. The engine loads when its section is within half a screen of the viewport and the browser is idle, and never while the page is being prerendered.
3. With reduced motion, the poster stays (or the engine renders one still frame if its adapter supports it).
4. It pauses when off-screen or when the tab is hidden, and calls `dispose()` when removed.
5. At most one heavy engine animates in the viewport at a time; the engine manager pauses the others.
6. Pixel ratio is capped at 2 (1.5 on small screens). If an engine fails to load, the poster stays.

**Supported engines**

| Engine | Use it for | Package choice | Size measured 17 Dec 2026 (brotli) |
| --- | --- | --- | --- |
| GSAP + ScrollTrigger + SplitText | Choreographed motion, text effects | `gsap` 3.15 | 43 KB |
| Lenis | Weighted scrolling on desktop | `lenis` 1.3 | 6 KB |
| Three.js | 3D scenes, shaders, WebGL backgrounds | `three` r187; WebGPU renderer with WebGL 2 fallback for new work | 108 KB minimal scene; 241 KB whole WebGPU build |
| Rive | Interactive illustrations, state machines | `@rive-app/canvas-lite` by default; `webgl2` only for Rive Renderer features | 356 KB lite; 982 KB webgl2 (JS + WASM) |
| Spline | Campaign pages and prototypes | `@splinetool/runtime`; core pages export to glTF and use the Three.js adapter | 1,760 KB (JS + WASM) |

Sizes are esbuild-minified bundles plus any WebAssembly file the runtime fetches. A new engine needs an adapter, a decision record and a row here.

**Page transitions**

- Default: separate pages with cross-document view transitions (`@view-transition { navigation: auto; }`). Since Firefox 162 this works in all major browsers; older browsers simply load the next page normally.
- Option, decided per concept: if the site needs one continuous 3D scene across pages, use Astro’s `<ClientRouter />` with `transition:persist` on the shared `<site-engine>` stage. Then elements must re-initialise on `astro:page-load`, focus moves to the new page’s heading, page-scoped engines are disposed on `astro:before-swap`, and analytics records page views manually.
- Speculation rules prefetch likely next pages in Chromium browsers; other browsers ignore them.

## Performance and accessibility budgets

Every page template must meet these budgets in CI; a page over budget fails the build. For reference, our test page built with Astro shipped 2.6 KB in total and scored 100 in Lighthouse on simulated mobile.

| Measure | Budget | Checked by |
| --- | --- | --- |
| Largest Contentful Paint, lab (simulated mobile) | ≤ 2.0 s | Lighthouse CI per template |
| Total Blocking Time, lab | ≤ 150 ms | Lighthouse CI per template |
| Cumulative Layout Shift | ≤ 0.05 | Lighthouse CI per template |
| Interaction to Next Paint, field (75th percentile) | ≤ 200 ms | real-user monitoring |
| JavaScript before first interaction, per page (engines excluded) | ≤ 50 KB brotli | `scripts/budget.mjs` on the build output |
| CSS loaded on every page | ≤ 10 KB brotli | `scripts/budget.mjs` |
| CSS per page in total | ≤ 30 KB brotli | `scripts/budget.mjs` |
| Largest image on first screen | ≤ 150 KB, AVIF, width and height set | `scripts/budget.mjs` |
| Engine code | never before first paint; one heavy engine animating per viewport | engine manager, code review |
| Lighthouse performance / accessibility / SEO | ≥ 95 / 100 / ≥ 95 | Lighthouse CI per template |

**Accessibility (WCAG 2.2 AA)**

- Reduced motion: no smooth scrolling, parallax or autoplaying engines; all content stays visible and readable.
- Canvases are `aria-hidden`; any meaning they carry is also in the HTML text next to them.
- Every interactive element is reachable by keyboard with a visible focus style; hover effects never hide focus.
- Split-text animations use SplitText’s screen-reader handling, so headings are read as words, not letters.
- Colour pairs in semantic tokens are checked for 4.5:1 contrast in CI.
- Alt text is required per language for published media (schema check); videos with speech have captions.
- Each page declares its `lang`; language twins link to each other.
- Testing: axe runs on every template in CI; a keyboard and VoiceOver pass happens before each release to `main`.

## Agent interface

Agents work through git, a small CLI and written conventions; there is no custom MCP server for the repository, because files and commands are cheaper and clearer for agents.

**AGENTS.md (under 200 lines, links to ARCHITECTURE.md)**

- What the site is, the folder map and the Astro boundary.
- How to: add a case study, add a section type, add an element, add an engine, translate, upload media, release.
- Commands and budgets.
- Never: push to `dev` or `main`; put media in git; add a client framework; use raw colours or sizes; import an engine outside `engines/`; print secrets.

**Skills** hold stable method only; anything that changes often (lists of projects, clients, tags) stays in content files.

- Official: GreenSock’s `gsap-skills`.
- Internal: `add-case-study`, `translate-content`, `new-section-type`, `engine-adapter`, `motion-house-style`, `release-checklist`.

**CLI** (`scripts/`, run with `pnpm`)

| Command | What it does |
| --- | --- |
| `pnpm dev` | Local dev server |
| `pnpm work:new <slug>` | Creates the Hungarian and English case-study files with a shared `translationKey` and media placeholders |
| `pnpm media:push <file>` | Uploads to object storage and adds a manifest entry; prints the media id |
| `pnpm i18n:status` / `pnpm i18n:lock` | Lists missing and stale translations / records approved translations |
| `pnpm check` | Lint (boundary, styles), types, schemas, translations, build, page budgets, accessibility, links |
| `pnpm shots --against=staging` | Screenshot comparison of every page and language |
| `pnpm fonts:check` | Verifies Hungarian glyph coverage of all fonts |

**What the site offers to outside agents**

- `llms.txt` at the root, listing pages per language.
- A Markdown version of each page at the same URL plus `.md`, generated from the same content files.
- Sitemaps per language.

**MCP:** only for systems outside the repository (Figma, analytics, GitHub). The current Payload staging MCP is retired after migration.

**Agent workflow:** branch from `dev` → change → `pnpm check` → pull request with preview link → a person reviews and merges.

## Human editing layer

People can read and edit every file directly, ask an agent in plain language, or use a self-hosted form editor; all three end in the same files and the same pull-request review.

- **Ask an agent:** the default for anyone. “Add the Aurora case study in both languages” becomes a pull request with a preview link.
- **Edit files directly:** content is readable Markdown and JSON; `ARCHITECTURE.md` and `AGENTS.md` explain where everything lives.
- **Form editor:** Pages CMS (MIT), self-hosted on Cloudflare Workers with a small database for users and sessions only. `.pages.yml` exposes case studies, journal posts, page text fields, shared items and interface strings as forms. Editors work on a content branch; saves are commits; a person merges.
- **Visual tweaks by designers:** a browser visual editor (for example Cursor’s) against the local dev server; the change lands as a normal pull request.
- **Out of reach of the form editor:** layouts, components, elements, engines and tokens. Those are code and go through agents or developers.

Verify before launch: whether self-hosted Pages CMS 3.x can store media in R2 (the hosted Pro plan can). If not, editors upload through a small upload page that runs the same code as `pnpm media:push` and returns a media id.

## Build, CI/CD, environments and hosting

The release flow stays as it is today (feature branch → `dev` → staging → a person releases to `main`); what changes is that every pull request is checked and previewed as static files.

**Toolchain**

- Node 22 LTS (22.12 or later, required by Vite 8), pnpm, TypeScript for `schema/` and `scripts/`.
- Astro pinned to an exact version (7.5.x at the start); upgraded once a year on a branch, gated by `pnpm shots`.
- Client dependencies are limited to the engines and libraries listed in this spec; anything else over 10 KB brotli needs a decision record.

**Pipelines (GitHub Actions)**

| Trigger | Steps | Result |
| --- | --- | --- |
| Pull request | install (cached) → `pnpm check` → build → deploy preview → screenshot comparison against staging → Lighthouse CI on templates | Preview link and check results on the pull request |
| Merge into `dev` | build → deploy | Staging |
| Pull request `dev` → `main`, merged by a person | build → stale-translation check → deploy → cache purge | Production |
| Hotfix | branch from `main` → pull request into `main` → merge `main` back into `dev` | Production fix |
| Schedule (hourly) | merge pull requests labelled `publish-at` whose time has passed | Scheduled publishing |

**Hosting**

- Option A (recommended): Cloudflare. Static assets on Workers, media in R2 with EU jurisdiction, video on Stream, forms on Workers, Web Analytics for field metrics.
- Option B: stay on Vercel for the site, with media in R2 and video on a streaming service.
- Either way the output is static files, so moving later costs a configuration change.

**Headers and caching**

- Content Security Policy generated by Astro’s CSP support (script and style hashes), plus HSTS, `Referrer-Policy` and `Permissions-Policy`.
- Hashed assets: cached for one year, immutable. HTML: short cache with revalidation; purged on release.

**Edge functions**

- Contact form: validation, Cloudflare Turnstile against spam, email through a transactional provider; we store no form data.
- Newsletter signup: forwards to the provider’s API.

**Search:** a Pagefind index per language, built with the site; no server.

**Secrets** stay in the host’s secret store and 1Password, as today; never in the repository.

## Enforcement rules and decision records

The architecture holds because tooling rejects violations; documentation explains the reasons, but the checks are what agents and people actually meet.

| Rule | Enforced by | Runs |
| --- | --- | --- |
| Astro APIs and `.astro` files only in `src/` and config | ESLint `no-restricted-imports` with folder overrides | pre-commit, CI |
| Outside pages approved in a decision record, no client UI framework (no `client:*` directives, no React, Svelte or Vue integrations) | `scripts/guard.mjs` scans source and `package.json` | CI |
| `three`, `@rive-app/*`, `@splinetool/*` imported only inside `engines/` | ESLint `no-restricted-imports` | pre-commit, CI |
| No raw colours, spacing, font sizes or z-index outside `tokens/` | stylelint | pre-commit, CI |
| Content matches schemas; every reference and media id resolves | schema validation during build | CI |
| No missing translations; no stale ones in releases | `pnpm i18n:status` | CI |
| Per-page JavaScript, CSS and image budgets | `scripts/budget.mjs` on the build output | CI |
| Accessibility | axe via Playwright on every template | CI |
| Visual changes are intended | `pnpm shots`, diff reviewed by a person | CI |
| No media in git | pre-commit hook blocks media types and files over 500 KB | pre-commit, CI |

**Decision records** live in `docs/decisions/NNNN-title.md` (context, decision, consequences). A new record is required for: a new engine, a client dependency over 10 KB brotli, any client framework, a change to the Astro boundary, a hosting change.

Initial records:

1. 0001: Astro as a replaceable build step.
2. 0002: Content as files in git; no CMS or database.
3. 0003: Light-DOM custom elements for behaviour.
4. 0004: The engine contract.
5. 0005: URL and language scheme.
6. 0006: Page transition model.
7. 0007: Hosting.

## Migration from Payload

The migration runs in five phases, each with an exit check; the current site stays live and untouched until the switch.

1. **Skeleton.** Decisions approved, decision records 0001–0007 written, repository skeleton with `AGENTS.md`, lint boundary and `pnpm check` working on empty pages.
   - Exit: `pnpm check` passes on the skeleton.
2. **Content export.** A script reads a read-only copy of production content through Payload’s API, maps each collection and block type to the new schemas, writes Markdown and JSON per language, uploads media to R2 with manifest entries, and keeps every slug.
   - Exit: all content validates; item counts per collection and language match Payload.
3. **Templates and kit.** Layouts and section components rebuilt in `.astro`; current animations ported into elements and engine adapters; tokens extracted from the current design.
   - Exit: every page type renders in both languages.
4. **Parity.** `pnpm shots` compares every page and language against the current production site, and an agent iterates until they match. A redirects file maps any changed URLs.
   - Exit: screenshot diffs approved, redirects tested, budgets green.
5. **Switch.** DNS moves to the new site; Payload stays read-only for 30 days while 404s and field metrics are watched; then Payload, MongoDB Atlas and the staging MCP are shut down.
   - Exit: no rise in 404s or field metric regressions over the 30 days.

## Risks and how we handle them

Each main risk has a structural answer, not a promise to be careful.

| Risk | How we handle it |
| --- | --- |
| Astro changes direction: Cloudflare bought it in January 2026, and it shipped two major versions that year | Only one folder may use Astro, enforced by a lint rule. We pin the version, upgrade once a year behind screenshot comparisons, and could replace it by rewriting that folder. |
| "You rebuilt a CMS anyway" (Sanity's critique) | The structure is deliberate: typed content schemas, shared text stored once and referenced, and an architecture document that explains it. |
| Colleagues who don't use git can't edit | A self-hosted form editor (Pages CMS) writes to the same files; anyone can also ask an agent in plain language. |
| Agent-written code drifts in quality | Lint rules enforce the boundaries. Every pull request runs schema, translation, page-weight, accessibility and screenshot checks, and a person merges. |
| Creative effects slow the site down | Engines load per section, only when it scrolls near. A page over its weight budget fails the build. |
| Payload features we lose: drafts, preview, scheduling | Drafts are branches; every pull request gets a preview link without a login; scheduled publishing is a timed merge. |

## Open decisions

Eight decisions are needed; the first three block the skeleton phase.

| Decision | Options | Recommendation | Needed before |
| --- | --- | --- | --- |
| Direction | Vanilla architecture with Astro as a build step; keep Next.js + Payload | Approve the vanilla architecture | Phase 1 |
| Hosting | Cloudflare; stay on Vercel | Cloudflare: site, media, video and forms in one place, R2 with EU jurisdiction | Phase 1 |
| Repository | New repository; rebuild inside the current site repository | New repository; archive the current site repository after the switch | Phase 1 |
| Source language for content | Hungarian; English | Whichever language new content is written in first | Phase 2 |
| Default language at `/` | `/hu/`; `/en/` | `/hu/` | Phase 2 |
| Page transition model | Separate pages with view transitions; one continuous 3D scene with client routing | Separate pages, unless the creative concept needs a persistent scene | Phase 3 |
| Spline on core pages | Runtime embed; export to glTF for the Three.js adapter | glTF export; runtime only on campaign pages | Phase 3 |
| Form editor at launch | Ship Pages CMS; agents and files only | Ship it only if someone outside the dev team edits content | Phase 4 |

## Appendix: measurements and browser support

**Method.** Measured on 17 December 2026 in a cloud workspace. The test page was built three ways with identical text, CSS and a menu button. Lighthouse 13.9.0 ran in headless Chrome with simulated mobile throttling; figures are the median of three runs, served locally with gzip. Library sizes are esbuild bundles (minified, unused code removed) compressed with brotli at quality 11, plus the largest WebAssembly file each runtime downloads. These are lab figures on a small test page, not field data for the future site.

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

## Sources

- [Lee Robinson: Coding agents and complexity budgets](https://leerob.com/agents)
- [Sanity: "You should never build a CMS"](https://www.sanity.io/blog/you-should-never-build-a-cms)
- [Muratcan Koylan on X](https://x.com/muratcan/status/1999901017337745873)
- [Ronan Berder on X: Pages CMS 3.0](https://x.com/hunvreus/status/2126484760730173640)
- [Pages CMS documentation](https://pagescms.org/docs/)
- [Michael Aufreiter on X: Editable](https://x.com/_mql/status/2125285012664992246)
- [Cloudflare: Astro is joining Cloudflare](https://blog.cloudflare.com/astro-joins-cloudflare/)
- [Astro blog: releases](https://astro.build/blog/)
- [InfoQ: Firefox 159 enables scroll-driven animations](https://infoq.com/news/2026/12/firefox-159-scroll-animations)
- [Can I use: cross-document view transitions](https://caniuse.com/cross-document-view-transitions)
- [web-features dataset](https://github.com/web-platform-dx/web-features)
- [AarambhDevHub/animato](https://github.com/AarambhDevHub/animato)
