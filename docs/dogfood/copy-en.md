# Paperweight dogfood site: English copy

Companion to [`IA.md`](IA.md). Final English. Every string here needs a Hungarian twin (register and rules in
`IA.md` section 10). Type curly quotes and the curly apostrophe (’) in content files. No dashes as punctuation.

Home, ladder index, How it works, Benchmarks and Contact section copy is in `IA.md` section 3. This file holds
what would not fit there:

1. Shared strings (navigation, footer, CTA, interface)
2. The six rung pages
3. Meter strings
4. Ladder page ledgers
5. How it works: “When code loads”
6. How it works: risks
7. The facts list, with the source of every number

Left out on purpose: the Cursor and WordPress migration figures from the spec's “Why this architecture”. They
are other people's numbers. The site states only what this repository measured or what the browser measures.

---

## 1. Shared strings

**`content/shared/nav.json`** (route → EN label; proposed HU label)

| Route | EN | HU |
| --- | --- | --- |
| `page:work` | Ladder | Létra |
| `page:how` | How it works | Működés |
| `page:benchmarks` | Benchmarks | Mérések |
| `page:contact` | Contact | Kapcsolat |

**`content/shared/footer.json`**: note “Paperweight. A starter for static, agent-editable websites.” Links: the
four routes above with the same labels.

**`content/shared/ctas.json`**, id `start-project`: heading “Start from the starter.”; text “Clone it, run pnpm
dev and replace the content.”; label “How to start”; route `page:contact`.

**`content/i18n/en.json`** changes

| Key | EN |
| --- | --- |
| `allWork` | All rungs |
| `viewCase` | Read the rung |
| `rung` (new) | Rung |
| `frameworkJs` (new) | Framework JavaScript sent |
| `adds` (new) | Adds |
| `address` | Where |
| `sceneStart` | Start the effect (unchanged) |
| `studioLink` | remove |
| `notFoundTitle`, `notFoundText`, `backHome`, `skipToContent`, `mainNav`, `languageSwitch`, `home`, `email`, `pause`, `play`, `marqueePause`, `sceneRetry`, `sceneUnavailable`, `videoPoster` | unchanged |
| `year`, `client`, `services` | keep (the kit still supports classic case studies); unused on this site |

---

## 2. Rung pages

Frontmatter limits: title ≤ 60 characters, summary 20–220, SEO description 50–170. Body: headings, paragraphs
and lists only, plus the one allow-listed `<Scene>` on rung 2.

Facts in `meta.json` (`facts`, shown in the page head and on the card): Rung · Framework JavaScript sent · Adds.

### 2.0 `content/works/html/en.mdx`

```
slug: one-html-file
title: One .html file
summary: Rung 0. Nothing to install and nothing to build. The right choice for a prototype, a report or a one-page campaign in one language.
seo.description: Rung 0 of the complexity ladder: one .html file with no build step. What it is good for, and the point where it stops scaling.
```

Facts: Rung “0” · Framework JavaScript sent “None” · Adds “Nothing. Libraries from a CDN if you need them”.

**## What it adds**

Nothing, and that is the point. One file fits in one agent context, opens in any browser and is shared as it is.

**## What it costs**

In our test, the hand-written page sent 0 KB of JavaScript and 3.3 KB in total, in 3 requests.

The cost comes later, when the file has siblings. Every page carries its own copy of the header, the navigation
and the footer. Nothing checks that the copies agree.

**## Use it when**

- You are making a prototype, an artifact or a design study in code.
- You are sending a report or a proposal that should open anywhere.
- The page is one campaign or event page in one language.

**## Step up when**

- You need npm packages, TypeScript or heavy WebGL. That is rung 1.
- You have several languages or many pages of the same kind. That is rung 2.

**## What you keep when you move**

Tokens, CSS, the site elements, motion and scenes. A page on this rung can load the same kit through an import
map, with no build.

**## In this repository**

`templates/2-astro-vanilla/tests/boundary/standalone.html` mounts a scene from the kit with no build step. A test runs it on every
release.

Sources: spec, “Measured: the same page built three ways” and “Climbing the ladder without lock-in”.

### 2.1 `content/works/vite/en.mdx`

```
slug: html-and-vite
title: HTML + Vite
summary: Rung 1. Plain HTML pages with npm packages, TypeScript and bundling. Right for an immersive one-off or a small site that is rarely edited.
seo.description: Rung 1 of the complexity ladder: HTML with Vite. It adds npm packages, TypeScript and hashed assets, and still sends no framework.
```

Facts: Rung “1” · Framework JavaScript sent “None” · Adds “npm packages, TypeScript, bundling, hashed assets”.

**## What it adds**

A package manager and a bundler. You can import libraries, write TypeScript and ship files with hashed names.

**## What it costs**

A build step and a `node_modules` folder to keep current. No framework reaches the visitor.

We have not measured a page on this rung in this repository. The figures on this site are for rungs 0, 2 and 5.

**## Use it when**

- The page is an immersive one-off: a WebGL product reveal, a configurator.
- The site has up to about five pages in one language and is rarely edited.

**## Step up when**

A second language arrives, or the fifth page of the same kind. Copying shared parts by hand stops being cheap.
That is rung 2.

**## What you keep when you move**

Everything in the kit, and your pages become the first layouts.

**## In this repository**

Not used here. Experiments live in a separate Vite project that imports the kit.

Source: spec, “Choosing a setup: the complexity ladder”.

### 2.2 `content/works/astro/en.mdx`

```
slug: vanilla-and-astro
title: Vanilla + Astro
summary: Rung 2. This site. Content files, languages, shared layouts, images and fonts, built into plain HTML with no framework in the browser.
seo.description: Rung 2 of the complexity ladder, and how this site is built: content as files, Astro as a replaceable build step, plain HTML to visitors.
```

Facts: Rung “2” · Framework JavaScript sent “0 KB measured” · Adds “Content files, languages, shared layouts,
images, fonts, SEO, per-page loading”.

**## What it adds**

Content lives in files: JSON for pages, MDX for long text, one folder per item. A schema checks every file.
One route map builds each page in Hungarian and English. Layouts and sections are written once.

**## What it costs**

For the visitor, nothing. In our test the Astro build sent 0 KB of JavaScript and 2.6 KB in total, less than the
hand-written file, because it inlined the small CSS and script.

For the team, one dependency. Astro ships major versions often. Only `src/` and `astro.config.ts` know about
it, and a lint rule keeps it that way.

Nothing 3D loads on this page until you press the button.

`<Scene id="ink-reveal" load="interaction" media="paper-stack" />`

**## Use it when**

- The site has many pages of the same kind, several languages, or content that other people edit.
- It has a few interactive parts: a filter, a calculator, a map. Custom elements handle these.

**## Step up when**

A component has state too complex for a custom element, or the framework component is the thing being shown.
That is rung 3, one page at a time, with a decision record.

**## What you keep when you move**

Content, schemas, the route and translation logic, tokens, CSS, elements, motion and scenes. Leaving Astro means
rewriting `src/` and the config.

**## In this repository**

Everything under `templates/2-astro-vanilla/`. This page is built from `content/works/astro/en.mdx`.

Sources: spec, “Measured: the same page built three ways” and “Risks and how we handle them”.

### 2.3 `content/works/islands/en.mdx`

```
slug: astro-with-islands
title: Astro + islands
summary: Rung 3. The same site, with React, Svelte or Solid components loaded only on the pages that use them. For complex state or real framework demos.
seo.description: Rung 3 of the complexity ladder: Astro with framework islands. A framework loads only on the pages that use it, and each island is approved.
```

Facts: Rung “3” · Framework JavaScript sent “58 KB on island pages, 0 elsewhere” · Adds “React, Svelte or Solid
components, hydrated where used”.

**## What it adds**

A framework component inside a static page. It loads when it scrolls into view or when the browser is idle.

**## What it costs**

React and React DOM are 58.0 KB after brotli, on every page that has an island. Pages without one stay at zero.

A page with an island has two owners of state. Each part of the DOM belongs to the framework or to an element,
never both.

**## Use it when**

- One component has complex state: a multi-step configurator, a rich editor.
- You present real framework components, for example in a UI portfolio.

**## Step up when**

Most screens are islands and sit behind a login. Then it is an app. That is rung 4.

**## What you keep when you move**

Shared layouts, navigation, motion and scenes stay vanilla. Islands talk to elements through attributes and DOM
events.

**## In this repository**

Allowed, not used. `scripts/guard.ts` accepts an island only in the files and on the pages that a decision
record names. Two fixtures prove the guard fails without one.

Sources: spec Appendix A, “Library sizes”; spec, “Climbing the ladder without lock-in”.

### 2.4 `content/works/app/en.mdx`

```
slug: framework-app
title: Framework app
summary: Rung 4. A client-side app with routing and state, behind a login. The framework runs on every screen, and search engines don't matter.
seo.description: Rung 4 of the complexity ladder: a framework app built with Vite, for tools and dashboards behind a login where search does not matter.
```

Facts: Rung “4” · Framework JavaScript sent “The framework, on every screen” · Adds “Client routing and state”.

**## What it adds**

A client router and shared state across screens. The server sends data, the browser builds the page.

**## What it costs**

The framework and your app code load before the first screen works. React and React DOM alone are 58.0 KB.

We have not measured an app on this rung in this repository.

**## Use it when**

The product is an internal tool, a dashboard or an editor in the browser, behind a login.

**## Step up when**

Public pages need the same data, or changes must run on a server. That is rung 5.

**## What you keep when you move**

Tokens, CSS and scenes. Scenes mount from a ref and dispose in the cleanup of an effect, through the same
contract.

**## In this repository**

Out of scope. It would be a separate project on its own subdomain. The marketing site can stay on rung 2.

Sources: spec, “Choosing a setup: the complexity ladder”; spec Appendix A, “Library sizes”.

### 2.5 `content/works/fullstack/en.mdx`

```
slug: full-stack-framework
title: Full-stack framework
summary: Rung 5. Next.js, SvelteKit, Nuxt and their peers. Server rendering per request, accounts and a database, for public pages with live data.
seo.description: Rung 5 of the complexity ladder: a full-stack framework. What it adds, what every page pays for it, and what we measured with Next.js.
```

Facts: Rung “5” · Framework JavaScript sent “114 KB on every page of our Next.js test” · Adds “Server rendering
per request, auth, database, server-side changes”.

**## What it adds**

A server that renders each request, knows who is logged in and writes to a database.

**## What it costs**

The framework and its router load on every page. Our Next.js test page sent 114 KB of framework JavaScript
after brotli, 449 KB to parse, before any of our own code ran.

The same scroll-turned 3D section transferred 367.5 KiB of JavaScript in Next.js with React Three Fiber and
43.9 KiB on this stack. Its first 3D draw came at 802 ms against 148 ms. Scrolling was equally smooth on both.

**## Use it when**

The product has accounts, a checkout, or public pages that show live data.

**## Step up when**

This is the top. Step down when a page turns out not to need the framework: it keeps its content and the kit.

**## What you keep when you move**

Everything outside `src/`: content, schemas, the route map, tokens, CSS, elements and scenes. Astro's CSP
hashing, image pipeline and font subsetting need replacements.

**## In this repository**

`bench/3d-scroll/next` runs this starter's chair section, unchanged, in a Next.js app.

Sources: spec Appendix A; `docs/benchmarks/3d-scroll.md`; spec, “Climbing the ladder without lock-in”.

---

## 3. Meter strings (`content/i18n/en.json`, new keys)

| Key | EN |
| --- | --- |
| `meterLive` | Your browser, now |
| `meterBuild` | At build |
| `meterLab` | Lab |
| `meterBudget` | Budget |
| `meterSource` | Source |
| `meterCached` | cached |
| `meterOverNetwork` | over the network |
| `meterAlreadyLoaded` | Already in your browser |
| `meterNotLoaded` | Not loaded yet |
| `meterReducedMotion` | Reduced motion is on: not loaded |
| `meterNoWebgl` | This browser has no WebGL 2: not loaded |
| `meterNotReported` | Not reported by this browser |
| `meterFilesNotReported` | files not reported |
| `meterLoaded` | Loaded |
| `meterAfterPaint` | after first paint |
| `meterNear` | when it came near the viewport |
| `meterOnPress` | when you pressed the button |
| `meterCode` | Code |
| `meterFirstFrame` | First frame |
| `meterFrames` | Frames drawn |
| `meterFramesNote` | It draws only when you scroll |
| `meterFrameInterval` | Frame interval, 95th percentile |
| `meterLongFrames` | Frames over 50 ms |
| `meterLongest` | Longest frame while loading |
| `meterPaused` | Paused |
| `meterNoJs` | JavaScript for this effect: 0 bytes |

---

## 4. Ladder page ledgers

### L3 “Not reasons to climb” (term · text · proof)

| Term | Text | Proof |
| --- | --- | --- |
| Animations and scroll effects | CSS view timelines follow the scrollbar. No script runs in the scroll path. | Home, “What this is” and “How a change ships” |
| 3D and WebGL | A scene is plain JavaScript on a small engine, loaded for its section only. | Home, “Six stepping stones” |
| Page transitions | The browser animates between two static pages. There is no client router. | Click any link in the menu |
| A contact or newsletter form | An HTML form and one small function at the edge. | Not built in this starter |
| Site search | A static index built with the site. | Not built in this starter |
| Carousels, tabs and modals | Custom elements, `popover` and `dialog`. | `templates/2-astro-vanilla/elements/` |
| Dark mode | Two themes from the same tokens. | `templates/2-astro-vanilla/tokens/` |
| We might need it later | Then climb later. The move keeps content, tokens, CSS and the kit. | “What every rung shares”, below |

### L4 “Common jobs” (term = job · text = rung and why)

| Job | Rung and why |
| --- | --- |
| A Claude artifact, a prototype, a design study in code | Rung 0. One file fits in one agent context and is shared as it is. |
| A shareable HTML report or proposal | Rung 0. Self-contained, opens anywhere, prints to PDF. |
| A one-page campaign in one language | Rung 0, or 1 with npm libraries. Nothing is shared or repeated. |
| An immersive one-off: a WebGL product reveal, a configurator | Rung 1. It needs npm, TypeScript and bundling, and has little content. |
| A small site of about five pages, one language, rarely edited | Rung 1. A few shared parts; copying them is still cheap. |
| A studio or company site: many pages, languages, case studies | Rung 2. Content files, languages, layouts and images, with no framework JavaScript. |
| A site with a few interactive parts: a filter, a calculator, a map | Rung 2. Custom elements handle these. |
| A UI portfolio that presents real React components | Rung 3. The framework is what is shown; load it only on those pages. |
| An internal tool or dashboard behind a login | Rung 4. App state and API data; search engines don't matter. |
| A web application: accounts, a database, a checkout | Rung 5. Server rendering, auth and changes on every request. |
| An app whose logic already lives in Go | Rung 5, with Go, templ and htmx. One language end to end. |

### L5 “What every rung shares”

| Term | Text | Ref |
| --- | --- | --- |
| Content | JSON and MDX files. They move unchanged. | `templates/2-astro-vanilla/content/` |
| Schemas and logic | Zod schemas, the route map, translation status. Plain TypeScript. | `templates/2-astro-vanilla/schema/`, `templates/2-astro-vanilla/lib/` |
| Tokens | Design tokens become CSS custom properties. | `templates/2-astro-vanilla/tokens/` |
| CSS | Layered stylesheets with no framework in them. | `templates/2-astro-vanilla/styles/` |
| The kit | Light-DOM elements, the one ticker, scenes on engine adapters. | `templates/2-astro-vanilla/elements/`, `templates/2-astro-vanilla/motion/`, `templates/2-astro-vanilla/scenes/`, `templates/2-astro-vanilla/engines/` |

---

## 5. How it works: W3 “When code loads”

| Term | Text | Proof |
| --- | --- | --- |
| Shell | Shared CSS and the few scripts every page needs. No scene code and no engine preloads. | `fact:shared-css` on every page |
| Page | The page's HTML, its sections' CSS and small element scripts. The first view works without JavaScript. | `fact:contact-js` on the contact page |
| Near the viewport | A scene loads when its section is within half a screen and the browser is idle. Never before first paint. | Home, the bill under “Six stepping stones” |
| On interaction | A scene loads only after you press its button. Until then only a poster and a button exist. | The scene on the rung 2 page |

---

## 6. How it works: W5 “Risks, and the structure that answers each”

| Risk (term) | Structural answer (text) | Enforced by (ref) |
| --- | --- | --- |
| Astro changes direction | Only one folder may import Astro. The version is pinned and upgraded once a year behind screenshot comparisons. | ESLint import rules; `templates/2-astro-vanilla/tests/boundary/standalone.html` |
| “You rebuilt a CMS anyway” | Yes, on purpose. Typed schemas, each shared fact stored once, and a document that explains the structure. | `templates/2-astro-vanilla/schema/`; `templates/2-astro-vanilla/docs/ARCHITECTURE.md` |
| Colleagues who don't use git can't edit | A git-backed form editor can write to the same files. Anyone can also ask an agent in plain language. | Not shipped in the starter; see “People who don't use git” |
| Agent-written code drifts | Lint enforces the boundaries. Schema, translation, weight, accessibility and screenshot checks run before every push to main. A person merges. | `pnpm ci:local`; `templates/2-astro-vanilla/docs/decisions/0010-local-ci.md` |
| Effects slow the site down | Scenes load per section, never before first paint. A page over its budget fails the build. | `templates/2-astro-vanilla/budgets.json`; `templates/2-astro-vanilla/tests/e2e/isolation.spec.ts` |
| Features a CMS gave us: drafts, preview, scheduling | A draft is a branch. A preview is a deployment per pull request. Scheduling is a timed merge. | `status: "draft"` in `meta.json`; the `draft-excluded` fixture |

Source for all six rows: spec, “Risks and how we handle them”.

---

## 7. Facts (`content/shared/facts.json`)

Every number the site prints. “Check” is the machine check in `scripts/check-facts.ts`; a dash means a dated lab
record with a source and no automatic check. Values marked ↻ will change with the rebuild and are re-measured
in task C3.

**The starter's templates** (source: `docs/architecture-final.md`, Appendix A, “The starter's templates”; also
`README.md`, “What you get”)

| Id | Value | Check |
| --- | --- | --- |
| `home-js` | 5.6 KB ↻ | `budget:home.js` |
| `home-js-later` | 44.8 KB ↻ | `budget:home.jsLater` |
| `case-js` | 4.2 KB ↻ | `budget:case-study.js` |
| `content-js` | 1.7 KB ↻ | `budget:content.js` |
| `contact-js` | 1 KB | `budget:contact.js` |
| `shared-css` | 3.6 KB ↻ | `budget:sharedCss` |
| `page-css` | 8.5 KB ↻ | `budget:home.css` |
| `home-first-image` | 50.3 KB | `budget:home.lcpImage` |
| `home-fcp-lab` | 0.90 s (`/hu/`) ↻ | – (Lighthouse CI, median of five) |
| `home-lcp` | 1.58 s ↻ | – (Lighthouse CI) |
| `lighthouse-perf` | 99–100 ↻ | – (Lighthouse CI) |
| `meter-js` | to be measured in task B4 | `tests/unit/meter-size.test.ts` |

**Scenes** (source: `pnpm budget`; today `templates/2-astro-vanilla/scenes/chair-turn/README.md`, `templates/2-astro-vanilla/scenes/ink-reveal/README.md`)

| Id | Value | Check |
| --- | --- | --- |
| `scene-chair` | 13.8 KB (cap 25) | `budget:scene.chair-turn` |
| `scene-ink` | 13.2 KB (cap 45) | `budget:scene.ink-reveal` |
| `scene-dither` | to be read from `pnpm budget` (README range 13.7–15.5 KB; cap 45) | `budget:scene.dither-develop` |
| `scene-glass` | to be read from `pnpm budget` (cap 45) | `budget:scene.fluted-glass` |
| `scene-stones` | to be measured in task B5 (cap 25) | `budget:scene.stepping-stones` |
| `chair-triangles` | 6,002 | – (`templates/2-astro-vanilla/scenes/chair-turn/README.md`) |
| `chair-triangles-benchmarked` | 9,176 | – (`docs/benchmarks/3d-scroll.md`, “Method”) |

**The same page built three ways** (source: `docs/architecture-final.md`, “Measured: the same page built three
ways”; method in Appendix A; 17 December 2026; the test pages are not in this repository)

| Id | Hand-written | Astro 7.5.2 | Next.js 16.5.3 |
| --- | --- | --- | --- |
| `tw-*-js` | 0 KB | 0 KB | 136 KB |
| `tw-*-total` | 3.3 KB | 2.6 KB | 143 KB |
| `tw-*-requests` | 3 | 2 | 9 |
| `tw-*-perf` | 100 | 100 | 97 |
| `tw-*-tbt` | 23 ms | 6 ms | 185 ms |
| `tw-*-lcp` | 0.76 s | 0.63 s | 0.77 s |

Also: `next-framework-js` 114 KB after brotli (116,489 bytes), `next-framework-parse` 449 KB (459,862 bytes);
source: Appendix A, the line under “Library sizes”.

To put these under a machine check later: add the three test pages as `bench/three-ways/` with a script that
writes a JSON file, and point the facts at it with a `bench:` check.

**The 3D scroll benchmark** (source: `docs/benchmarks/3d-scroll.md`; check `bench:` against
`templates/2-astro-vanilla/src/lab/benchmarks/3d-scroll.json`; 19 December 2026)

| Id | Astro + OGL | Next.js + R3F |
| --- | --- | --- |
| `bench-*-first-draw` | 148 ms | 802 ms |
| `bench-*-js` | 43.9 KiB | 367.5 KiB |
| `bench-*-total` | 268.0 KiB | 591.9 KiB |
| `bench-*-requests` | 16 | 14 |
| `bench-*-fcp-mobile` | 751 ms | 751 ms |
| `bench-*-lcp-mobile` | 1,635 ms | 1,726 ms |
| `bench-*-lcp-spread` | 374.7 ms | 0.5 ms |
| `bench-*-tbt-mobile` | 0.0 ms | 36.5 ms |
| `bench-*-p95-1x`, `bench-*-p95-4x` | 16.7 ms | 16.7 ms |
| `bench-*-script-4x` | 83.7 ms | 112.7 ms |
| `bench-*-heap-4x` | 4.0 MiB | 8.9 MiB |
| `bench-*-missed` | 0 | 0 |

Loading table rows for M5 (requests / transferred KiB): JS 10 / 43.9 and 8 / 367.5; HTML 1 / 2.7 and 1 / 2.0;
CSS 1 / 3.0 and 1 / 3.8; GLB 1 / 59.9 both; texture 1 / 43.6 both; poster 1 / 67.6 both; font 1 / 47.4 both.

**Library sizes** (source: `docs/architecture-final.md`, Appendix A, “Library sizes (brotli)”)

`lib-lenis` 5.5 KB · `lib-gsap-core` 24.6 KB · `lib-react` 58.0 KB · `lib-three-min` 107.8 KB ·
`lib-rive-lite` 355.9 KB · `lib-spline` 1,760.2 KB. `lib-ogl-parts` 11,679 bytes (source:
`templates/2-astro-vanilla/docs/decisions/0009-chair-turn.md`, “JavaScript cost”).

**The 80 files** (source: `docs/architecture-final.md`, “Where single .html files work and where they break”)

`eighty-case-studies` 30 · `eighty-core-pages` 10 · `eighty-languages` 2 · product 80 (computed, not stored).

**Browser dates** (source: `docs/architecture-final.md`, Appendix A, “Browser support”)

`date-scroll-driven` 27 October 2026 · `date-cross-document-vt` 8 December 2026.

**Counted at build** (no stored value; the check is the count)

| Id | Counted from | Today |
| --- | --- | --- |
| `fixtures` | `templates/2-astro-vanilla/tests/fixtures/cases.ts` | 28 in the spec (Appendix D); recount |
| `site-pages` | `lib/routes.ts` route entries | 22 after the rebuild |
| `section-types` | `SECTION_TYPES` in `templates/2-astro-vanilla/schema/page.ts` | 13 today, 19 after the rebuild |
| `scenes` | `templates/2-astro-vanilla/scenes/registry.js` | 5 today, 6 after the rebuild |

**Budgets** are never facts. They are read from `templates/2-astro-vanilla/budgets.json` at build through `BudgetRef`.

**Numbers that would be good to have and do not exist yet**

| Number | How to get it |
| --- | --- |
| A page on rung 1 (HTML + Vite) | Build the three-ways test page with Vite; add it to `bench/three-ways/` |
| A page on rung 3 (one React island) | Same page with one `client:visible` island; measure with the same Lighthouse settings |
| Field data for this site | None until real-user monitoring exists. The live meter shows one visitor their own numbers and stores nothing |
| A mid-range Android phone on the stones scene | The device test in the spec (“Motion on real devices”); record it in `scenes/stepping-stones/README.md` |
