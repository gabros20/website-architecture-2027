# Paperweight dogfood site: information architecture and content design

Status: built through C4 on branch `feat/dogfood-site` (21 December 2026), not yet committed. Waiting for the
owner: the screenshot baselines (C4) and the Hungarian review and lock (C5).
Companion file: [`copy-en.md`](copy-en.md) holds the long copy (rung pages, shared strings, the facts list).

This document replaces the fictional studio content of the starter in `code/` with a site about the starter itself.
The site is the website, the code and the test at once. Every claim on it is either a number from a file in this
repository (the file is named) or a number measured in the visitor's browser while they read.

Conventions used below:

- **KB** means KiB of brotli-compressed bytes, as everywhere in this repository (`code/budgets.json`).
- **Spec** means `docs/architecture-final.md`. **Bench** means `docs/benchmarks/3d-scroll.md`.
- **Fact id** (`fact:home-js`) is an entry in the new `content/shared/facts.json` (section 4.1). Sections never
  type a number; they point at a fact.
- EN copy is final. Every EN string needs a Hungarian twin: section 10 gives the register and the rules.
- Copy uses curly quotes (the content lint rejects straight double quotes) and no dashes as punctuation. Where
  this document shows a straight apostrophe in copy, type the curly one (’) in the content file, as the current
  content does.

---

## 1. The story in five lines

1. **After 10 seconds (hero):** Paperweight is a starter for websites that send plain HTML, and this page is its
   demo, its code and its test.
2. **After one scroll (the bill and the statement):** the page shows what it has cost my browser so far, in
   kilobytes and milliseconds, and states the four rules: plain HTML to visitors, content as files in git, a
   replaceable build step, every rule a check that fails the build.
3. **In the middle (80 files, three ways, the stones):** one .html file is enough until a site has two languages
   and shared parts. There are six setups from one file to a full-stack framework. You climb only when a named
   need forces it. This site stands on the third stone.
4. **Near the end (effects and 3D):** a shader and a scroll-driven 3D scene run on this page and print their own
   bill. The same 3D section built with Next.js and React Three Fiber transferred 367.5 KiB of JavaScript against
   43.9 KiB, and drew its first frame at 802 ms against 148 ms (Bench).
5. **At the end:** I know who this is for, what it refuses to do, what it holds to, and how to start: clone the
   repository, run `pnpm dev`, replace the content.

---

## 2. Page map

Five page keys and six rung pages, in Hungarian and English: 22 HTML pages plus two 404 pages.

| Route key | Template (budget) | HU URL | EN URL | Job |
| --- | --- | --- | --- | --- |
| `page:home` | `home` (60 KB JS) | `/hu/` | `/en/` | The whole story in one scroll, with live proof |
| `page:work` | `content` (25 KB) | `/hu/letra/` | `/en/ladder/` | The ladder in full: six rungs, what is not a reason to climb, common jobs |
| `work:html` | `case-study` (60 KB) | `/hu/letra/egy-html-fajl/` | `/en/ladder/one-html-file/` | Rung 0 |
| `work:vite` | `case-study` | `/hu/letra/html-es-vite/` | `/en/ladder/html-and-vite/` | Rung 1 |
| `work:astro` | `case-study` | `/hu/letra/vanilla-es-astro/` | `/en/ladder/vanilla-and-astro/` | Rung 2: this site. Also “how a page is built” |
| `work:islands` | `case-study` | `/hu/letra/astro-szigetekkel/` | `/en/ladder/astro-with-islands/` | Rung 3 |
| `work:app` | `case-study` | `/hu/letra/framework-app/` | `/en/ladder/framework-app/` | Rung 4 |
| `work:fullstack` | `case-study` | `/hu/letra/full-stack-framework/` | `/en/ladder/full-stack-framework/` | Rung 5 |
| `page:how` | `content` (25 KB) | `/hu/mukodes/` | `/en/how-it-works/` | Folders, loading tiers, checks, risks with structural answers |
| `page:benchmarks` | `content` (25 KB) | `/hu/meresek/` | `/en/benchmarks/` | Every number, its method and its limits; the 3D test object |
| `page:contact` | `contact` (10 KB) | `/hu/kapcsolat/` | `/en/contact/` | How to start; where to write |

**Why this mapping.**

- The case-study template becomes a rung of the ladder. It already has a budget, an isolation test, a screenshot
  baseline and a Markdown twin. Six rungs are six items of the same kind, which is exactly what the template is for.
- `page:work` keeps its route key. `lib/routes.ts` needs a work index for the language switcher, and its slug must
  equal `segments.work`. Only the slug and the segment change: `segments.work` becomes `{ "hu": "letra", "en": "ladder" }`.
- `page:studio` is replaced by `page:how`. `page:benchmarks` is new.
- The contact page stays the lightest page on the site and carries no meter. It is the proof of the claim
  “a page loads only what it uses” (`fact:contact-js`).

**Navigation** (`content/shared/nav.json`): Ladder · How it works · Benchmarks · Contact.
HU: Létra · Működés · Mérések · Kapcsolat. Four items instead of three: check the header at 320 px (risk R6).

**Footer** (`content/shared/footer.json`): note “Paperweight. A starter for static, agent-editable websites.”;
links to the four pages above.

**What gets deleted**

| Path | Action |
| --- | --- |
| `content/works/forma`, `soma`, `tempo` | Delete. Replaced by `html`, `vite`, `astro`, `islands`, `app`, `fullstack` |
| `content/pages/studio/` | Delete. Replaced by `content/pages/how/` |
| `content/pages/home/*.json`, `work/*.json`, `contact/*.json` | Rewrite (same files) |
| `content/shared/clients.json`, `services.json` | Empty the `items` arrays (the schemas allow it). Rung facts move to `meta.json` (task B2) |
| `content/shared/ctas.json` | Keep id `start-project` (the case-study layout names it); new text |
| `content/i18n/*.json` | `studioLink` removed; `allWork`, `viewCase`, `address` reworded; meter strings added |
| `content/i18n/glossary.json` | Studio terms out; ladder terms in (section 10) |
| Home sections `featured`, `process` (photo rail), `about`, `iv`, `table`, `clients`, `inside` | Gone from the page. The section types stay in the kit and in `/_specimen` |
| Media used only by the studio story (`forma-*`, `tempo*`, `soma*`, `atelier`, `process-*`, `type-blocks`, `tools`) | Delete in the last task (C4), after the specimen, scene manifests and fixtures stop naming them |
| `code/docs/studio-studies.md` | Cut to the images that remain (`fold`, `ink-bloom`, `paper-stack`) |
| Screenshot baselines `soma-*`, `tempo-*`, `studio-*` | Delete. All others are regenerated (section 8) |

**What is kept unchanged:** the hero layout and its `fluted-glass` effect, the type (Inter Variable, Fraunces
Variable), the tokens and themes, the twelve-ray mark (`src/components/Mark.astro`), the name Paperweight, the
arrival model, the `Base` layout, every existing element, the hosting policy.

**Images kept:** `fold` (hero), `ink-bloom` (home shader section), `paper-stack` (the interaction scene on rung 2).
Everything else on the site is type, diagrams, numbers and code. Rung pages get a drawn cover (section 3.3), so no
new photograph is needed anywhere.

---

## 3. Pages and sections

Each section lists: **Job**, **Copy** (final EN), **Visual**, **Built from**, **Numbers** (source file),
**Fallback** (reduced motion, no JavaScript), **Proof** (what in the browser or the build proves the claim).

New section types are specified once in section 3.7. Their names: `figures`, `multiply`, `compare`, `path`,
`ladder`, `ledger`.

### 3.1 Home (`content/pages/home/{hu,en}.json`)

Page title: “A starter that sends plain HTML”. SEO description: “Paperweight is a starter for static websites
that agents can edit. Visitors get plain HTML, CSS and JavaScript. This page measures its own cost as you read.”

Sixteen sections. Order and ids are the same in both languages.

#### H1 · `hero` (type `hero`) – section 5 has the detail

- **Job:** name the thing and make the one-sentence promise.
- **Copy:** heading “Paperweight”. Lede: “A starter for websites that send plain HTML. This page is the demo, the
  code and the test.” No eyebrow (adding one would change the kept layout).
- **Visual:** unchanged. The name at poster size, the lede in the right column, the `fold` photograph through
  reeded glass (`fluted-glass`, `load: "visible"`, `media: "fold"`).
- **Built from:** `Hero.astro`, `scenes/fluted-glass`. No change.
- **Numbers:** none.
- **Fallback:** poster image in the HTML; no entrance on history traversal, under reduced motion or without JS
  (`code/ANIMATION.md`).
- **Proof:** the next section reports when the hero's scene code arrived relative to first paint.

#### H2 · `bill` (type `figures`, live)

- **Job:** first live proof, directly under the hero. Show what the page has cost so far.
- **Copy:** heading “This page, so far”. Intro: “Measured in your browser as you read. Nothing is sent
  anywhere.” Note under the tiles: “Scroll on. The JavaScript number grows only when a section needs it.”
- **Tiles** (label, live key, build fact shown before and without JS):

  | Label | Live key | Build fact | Budget shown |
  | --- | --- | --- | --- |
  | JavaScript before you touched anything | `page.js.initial` | `fact:home-js` | 60 KB |
  | JavaScript loaded since | `page.js.later` | `fact:home-js-later` | none |
  | CSS | `page.css` | `fact:page-css` | 30 KB |
  | HTML | `page.html` | none (live only) | none |
  | Requests | `page.requests` | none (live only) | none |
  | First contentful paint | `paint.fcp` | `fact:home-fcp-lab` (labelled “lab, simulated mobile”) | none |

- **Visual:** six tiles in a row of three (two on phones). Each tile: big tabular number, unit, label, one small
  line that says where the number comes from (“your browser, now” or “build, 21 Dec 2026”). A thin bar under the
  two budgeted tiles shows the share of the budget used. No count-up animation: a number appears as measured.
- **Built from:** new `figures` section + new `site-meter` element (section 4).
- **Numbers:** `fact:home-js`, `fact:home-js-later`, `fact:page-css`, `fact:home-fcp-lab` from spec Appendix A
  (“The starter's templates”), to be re-measured in task C3; budgets from `code/budgets.json`.
- **Fallback:** without JS the tiles show the build facts and the source line. Reduced motion changes nothing
  (nothing moves).
- **Proof:** the tile values equal the browser's own Resource Timing entries; `tests/e2e/meter.spec.ts` compares
  them. The build value next to it is checked against `.astro/budget-report.json` by `scripts/check-facts.ts`.

#### H3 · `what` (type `statement`)

- **Job:** the four rules in one sentence the reader cannot miss.
- **Copy:** eyebrow “What this is”. Text: “Visitors get plain HTML, CSS and JavaScript. Content is files in git.
  Astro is a build step you can replace. Every rule is a check that fails the build.”
- **Visual:** existing statement on the ink theme; words darken per line on a view timeline.
- **Built from:** `Statement.astro`. No change. Add a one-line meter under it (`meter: "css"`, section 4.4):
  “JavaScript for this effect: 0 bytes. It is a CSS view timeline.”
- **Numbers:** none.
- **Fallback:** text fully visible without view timelines, under reduced motion and without JS.
- **Proof:** the meter line is static text backed by a test: `tests/e2e/motion.spec.ts` already asserts the
  animation's timeline is a `ViewTimeline`; the isolation test shows no script request for it.

#### H4 · `why` (type `text`)

- **Job:** why now, in two short paragraphs.
- **Copy:** heading “Why now”.
  1. “Coding agents edit files well. A CMS keeps content in a database behind an admin panel. Here the content is
     JSON and MDX in git, an agent or a person edits it, and a person reviews one diff.”
  2. “Browsers caught up too. Scroll-driven animations work in every major browser since 27 October 2026.
     Page-to-page view transitions followed on 8 December 2026. Effects that needed a library now need CSS.”
  Link (`more`): “How it works” → `page:how`.
- **Visual:** existing `text` story layout (label left, Fraunces paragraph right), `site-reveal`.
- **Built from:** `Text.astro`, with `studioLink` generalised to `more` (task B2).
- **Numbers:** both dates from spec Appendix A, table “Browser support for the platform features”.
- **Fallback:** visible in normal flow.
- **Proof:** the next sections use both features. Clicking any nav link shows a cross-document view transition
  with no client router (`tests/e2e/transitions.spec.ts`).

#### H5 · `who` (type `text`)

- **Job:** who it is for and who it is not for.
- **Copy:** heading “Who it is for”.
  1. “Sites with many pages of the same kind, more than one language, and people or agents who change content
     every week. Studio sites, company sites, portfolios, documentation.”
  2. “It is not for an app behind a login. It is not for a team where many non-technical people edit every day.
     Those need a higher rung of the ladder, or a CMS.”
- **Visual / Built from:** as H4.
- **Numbers:** none. Claims from spec, “Choosing a setup” (rung 2 row; “A CMS is a separate decision”).
- **Fallback:** as H4.
- **Proof:** the ladder section (H9) lets the reader test their own case.

#### H6 · `eighty` (type `multiply`, new)

- **Job:** show where a single .html file works and where it breaks.
- **Copy:** heading “One file is enough, until it is 80”.
  - Left column, label “Works for”: “A prototype. A report. A pitch microsite. A landing page in one language.”
  - Right column, label “Breaks at”: “30 case studies and 10 core pages, in Hungarian and English, are 80 HTML
    files. Each has its own header, navigation, footer, meta tags and language links.”
  - Under the grid, two result lines: “By hand: one new menu link is 80 edits and 80 diffs to review.” and “With
    shared files: one template and two labels. The build writes the 80 pages and the checks read them.”
- **Visual:** a grid of 80 small page glyphs (8 rows of 10; the first 40 marked HU, the last 40 EN). Each glyph is
  a rectangle with a header line. While the section crosses the viewport, a vermilion mark lands on each header
  line in reading order: the edit being repeated 80 times. Beside the grid sits one larger glyph, “1 template”,
  with two small labels, marked once at the start. Small boxes only (the Safari rule in `code/AGENTS.md`).
- **Built from:** new `multiply` section. CSS only: one named view timeline on the section; each glyph's
  `animation-range` is computed from two custom properties set by `:nth-child` rules (row and column), because
  the CSP blocks inline `style` attributes. About 0.5 KB of CSS, 0 KB of JavaScript.
- **Numbers:** 30, 10, 2 and 80 from spec, “Where single .html files work and where they break”. The glyph count
  is rendered from `pages × languages` in the content, so the picture cannot disagree with the sentence.
- **Fallback:** without view timelines, under reduced motion or without JS: all 80 glyphs are shown marked (the
  end state), and the two result lines carry the meaning.
- **Proof:** this site is the right-hand case. The meter line under the grid reads from the build:
  “This site: 22 pages from 1 header template” (`fact:site-pages`, counted from `lib/routes.ts` at build).

#### H7 · `three-ways` (type `compare`, new)

- **Job:** show that the build step costs the visitor nothing and that a framework does.
- **Copy:** heading “The same page, built three ways”. Intro: “One case-study page with the same text, CSS and
  menu button. Lighthouse on simulated mobile, median of three runs.” Series: “Hand-written .html”, “Astro”,
  “Next.js”. Rows: “JavaScript downloaded”, “Total downloaded”, “Requests”, “Total Blocking Time”. Note: “On a
  page this small all three are fast. The difference is what ships before any of your own code runs. Lab
  figures on a test page, 17 December 2026.” Link: “Method and limits” → `page:benchmarks`.
- **Visual:** four small bar groups, three bars each, each group on its own scale, the value printed at the end
  of each bar. Bars grow from zero as the group enters the viewport (CSS view timeline, `scale` on small boxes).
  The same data as a real `<table>` below the bars for screen readers and for copying.
- **Built from:** new `compare` section, modelled on the bar markup of
  `code/src/pages/lab/benchmarks/[name].astro` (`<svg><rect width="N%">`, which the CSP allows).
- **Numbers:** `fact:tw-html-js` 0 KB, `fact:tw-astro-js` 0 KB, `fact:tw-next-js` 136 KB; totals 3.3 / 2.6 / 143 KB;
  requests 3 / 2 / 9; TBT 23 / 6 / 185 ms. All from spec, “Measured: the same page built three ways”, method in
  spec Appendix A. The three test pages are not in this repository: the note on the Benchmarks page says so.
- **Fallback:** bars at full length without view timelines, under reduced motion or without JS. The table is
  always there.
- **Proof:** the reader is on the Astro variant now. H2 shows the live equivalent for this page.

#### H8 · `stones` (type `path`, new; scene `stepping-stones`, new) – the complex 3D section

- **Job:** show the ladder as six stepping stones and prove that 3D is not a reason to climb.
- **Copy:** heading “Six stepping stones”. Intro: “From one .html file to a full-stack framework. Each stone adds
  something and costs something for good. Step up only when a need with a name forces you.”
  Steps (title; text; figure):
  0. “One .html file”; “Nothing to install. Right for a prototype or a one-page campaign.”; “Framework
     JavaScript: none”
  1. “HTML + Vite”; “npm packages, TypeScript and bundling for a few pages.”; “Framework JavaScript: none”
  2. “Vanilla + Astro”; “Content files, languages, shared layouts, images and fonts. This site stands here.”;
     “Framework JavaScript: 0 KB measured”
  3. “Astro + islands”; “React, Svelte or Solid components, loaded only where a page uses them.”; “58 KB on
     island pages”
  4. “Framework app”; “Client routing and state for an app behind a login.”; “At least the framework, on every
     screen”
  5. “Full-stack framework”; “Server rendering per request, accounts, a database.”; “114 KB on every page of our
     Next.js test”
  Caption under the stage: “The red part of each stone is the framework JavaScript a visitor downloads by
  default. The first three stones have none.” Link: “The ladder in full” → `page:work`.
- **Visual:** a pinned stage, one viewport high, over a 400lvh runway. Six stones rise from left to right like
  steps on a sheet of paper. Each stone is a paper-white slab; on top sits a vermilion block whose height is the
  framework JavaScript sent by default (0, 0, 0, 58, 58, 114 KB). Stone 4's red block has an open, hatched top:
  “at least”. The scene opens on an overview of all six. Scrolling moves the camera from stone to stone with a
  small orbit; the matching text step lights up beside the canvas; stone 2 carries a small ring: “this site”.
  The scene draws only when the scroll position or the size changes.
- **Built from:** `site-pin` (unchanged) + `site-scene` (unchanged) + new scene `scenes/stepping-stones` on the
  OGL adapter + new `path` section. Step highlight is CSS only: `site-pin` already writes `--p` on the stage; each
  step computes its own opacity from `--p` and its index (`max()` for the absolute value, index from
  `:nth-child`). Spec in section 3.7.
- **Numbers:** 58.0 KB React + React DOM and 114 KB Next.js framework JavaScript from spec Appendix A (“Library
  sizes” and the line under it); 0 KB from spec, three-ways table. Stone 1 and stone 4 are **not measured** in
  this repository and the copy says “none” (by definition of the setup) and “at least”.
- **Fallback:** the poster (`public/stones/poster.webp`, the overview frame captured from the scene's own first
  draw) and the six steps as an ordered list in normal flow. No runway: the pin collapses, as the chair's does
  today. Applies to reduced motion, no JS, no WebGL 2 and a failed load.
- **Proof:** a scene meter under the stage (section 4.3): when the code loaded relative to first paint, how many
  bytes it took, how long until the first frame, and “frames drawn”, which only rises while the reader scrolls.

#### H9 · `questions` (type `ladder`, new) – the rebuilt diagram

- **Job:** let the reader pick their rung. This is the widget dropped from the recommendation Doc.
- **Copy:** heading “Five questions, six setups”. Intro: “Ask from the top. The first yes picks the setup. If
  every answer is no, one .html file is enough.”
  1. “Public pages plus a logged-in app with server-side data and changes?” → rung 5
  2. “An app behind a login, where search engines don't matter?” → rung 4
  3. “A few components with complex state, or real framework components to show?” → rung 3
  4. “Several languages, or many pages of the same kind?” → rung 2
  5. “npm packages, TypeScript, heavy WebGL, or a few pages that share parts?” → rung 1
  Otherwise → rung 0.
  Below, label “Not reasons to climb”: “Animations and scroll effects. 3D and WebGL. Page transitions. A contact
  form. Site search. Carousels, tabs and modals. Dark mode. We might need it later.” Reset button: “Start again”.
- **Visual:** left, the five questions as a form, each with Yes and No. A question is dimmed until the one above
  it is answered No. Right, six rungs drawn as a staircase (rung 5 at the top); the chosen rung fills with the
  mark colour and links to its page. The Yes label of each question includes its result in words (“Yes: rung 4,
  framework app”), so the answer does not depend on colour or on seeing the staircase.
- **Built from:** new `ladder` section. No JavaScript: radio inputs and `:has()` select the first Yes;
  `<button type="reset">` clears the form. About 0.7 KB of CSS.
- **Numbers:** none. Questions and the “not reasons” list are from spec, “Choosing a setup: the complexity
  ladder”; the title from the recommendation Doc notes.
- **Fallback:** identical without JS. Under reduced motion the fill has no transition. Without `:has()` (below
  the supported floor) the questions and the six rungs still read as two plain lists.
- **Proof:** meter line: “JavaScript for this diagram: 0 bytes.” Backed by the isolation test and by viewing
  the source.

#### H10 · `ship` (type `rail`, with code steps)

- **Job:** how it works for the people and agents who edit it.
- **Copy:** heading “How a change ships”. Six steps (title; code; text):
  1. “Edit”; `content/pages/home/hu.json`; “An agent or a person changes a file. Content is JSON and MDX in git.”
  2. “Check”; `pnpm check`; “Schemas, translations, lint and unit tests. It takes seconds.”
  3. “Build”; `pnpm build`; “Astro turns the files into plain HTML, CSS and JavaScript in dist/.”
  4. “Test”; `pnpm test:site`; “The built pages are tested: valid HTML, budgets, fonts, browser tests,
     screenshots.”
  5. “Review”; `git diff main`; “A person reads one diff and a preview, then merges.”
  6. “Ship”; `git push origin main`; “The pre-push hook runs the whole pipeline. If a check fails, the push is
     refused.”
- **Visual:** the existing pinned rail: the stage holds, six cards travel sideways on a view timeline, a thin bar
  fills. Each card shows its command or path in a code block where the photograph used to be. Only commands and
  paths are shown, never invented terminal output.
- **Built from:** `Rail.astro` with `media` optional and a new optional `code` per step (task B2).
- **Numbers:** none. Commands from `code/AGENTS.md`; the hook from `code/docs/decisions/0010-local-ci.md`.
- **Fallback:** a horizontal scroller with scroll snap (the rail's existing rest state).
- **Proof:** every command on the cards exists in `code/package.json`. A unit test asserts that each `code`
  value starting with `pnpm ` names a real script (task B2).

#### H11 · `checks` (type `marquee`)

- **Job:** name the checks; keep the pace up between two heavy sections.
- **Copy:** items: “Budgets”, “Translations”, “Accessibility”, “Content Security Policy”, “Screenshots”,
  “Lighthouse”, “Import boundaries”, “Asset isolation”, “Valid HTML”, “Fonts”. `reverse: false`.
- **Visual / Built from:** existing `site-marquee` with its pause button. No change.
- **Numbers:** none. Names from `code/AGENTS.md` (“Commands”) and `README.md`.
- **Fallback:** first row still, button hidden.
- **Proof:** each word is a step of `pnpm verify` or `pnpm ci:local`. The How it works page lists the command
  behind each one (W4).

#### H12 · `effect` (type `scene`, scene `dither-develop`, media `ink-bloom`) – the effects section

- **Job:** show a shader effect and its bill.
- **Copy:** caption: “A shader over a photograph. Its code loads when the section comes within half a screen and
  pauses when it leaves. The bill is below.”
- **Visual:** the existing scene: the photograph as a three-tone dither that develops back into the photograph
  as it rises through the viewport; the pointer develops a patch. Existing pause button.
- **Built from:** `SceneBlock.astro` + `scenes/dither-develop`, plus `meter: true` (section 4.3).
- **Numbers:** build fallback `fact:scene-dither` (activated weight from `pnpm budget`; today the README gives the
  range 13.7–15.5 KB per scene) against its 45 KB cap in `code/budgets.json`.
- **Fallback:** the poster. Visible-tier scenes do not load under reduced motion (`elements/site-scene.js`).
- **Proof:** the scene meter: time of load relative to first paint, bytes over the network, time to first frame,
  frame pacing while it plays. If the hero already loaded OGL, the meter shows the engine at 0 bytes “already
  loaded”, which is itself the point of a shared engine.

#### H13 · `chair` (type `compare`)

- **Job:** bring the 3D scroll benchmark onto the home page.
- **Copy:** heading “One chair, two stacks”. Intro: “The same scroll-turned 3D section, with the same model,
  texture, shader and type, built on this stack and on Next.js with React Three Fiber.” Series: “Astro + OGL”,
  “Next.js + R3F”. Rows: “First 3D draw”, “JavaScript transferred”, “Whole page transferred”, “95th-percentile
  frame interval while scrolling”. Note: “Both held 60 frames per second, and Next.js made two fewer requests.
  The difference is what loads before the model can draw. One machine, lab runs, 19 December 2026.” Link: “See
  the test object and the method” → `page:benchmarks`.
- **Visual:** as H7. The fourth row shows two equal bars on purpose.
- **Built from:** `compare`.
- **Numbers:** 148 / 802 ms; 43.9 / 367.5 KiB; 268.0 / 591.9 KiB; 16.7 / 16.7 ms; requests 16 / 14. All from
  Bench (tables “Loading” and “Scroll”). `scripts/check-facts.ts` compares them with
  `code/src/lab/benchmarks/3d-scroll.json`.
- **Fallback:** as H7.
- **Proof:** the H8 meter is the live half of this comparison on the reader's own device. The chair itself runs
  on the Benchmarks page (M4).

#### H14 · `values` (type `ledger`, new) – section 6 has the full set

- **Job:** state what the starter holds to, each with a pointer to its proof.
- **Copy:** heading “What we hold to”. Six rows, text in section 6.
- **Visual:** a ruled list. Each row: a numbered term on the left, one or two sentences in Fraunces on the right,
  and a small “Proof” line that links to a section of this page or to a file path.
- **Built from:** new `ledger` section; rows reveal once with `site-reveal`.
- **Numbers:** `fact:fixtures` (number of fixtures, counted at build from `code/tests/fixtures/cases.ts`).
- **Fallback:** visible in normal flow.
- **Proof:** each row names its own.

#### H15 · `total` (type `figures`, live)

- **Job:** close the loop opened by H2. Show what the whole page cost.
- **Copy:** heading “This page, in full”. Intro: “The same meter as at the top, after every section has had
  its chance to load.” Tiles: “JavaScript before you touched anything” (`page.js.initial`), “JavaScript loaded by
  sections” (`page.js.later`), “Images” (`page.img`), “Everything” (`page.total`), “Scenes loaded”
  (`scenes.count`, with a list: scene id and seconds after first paint), “Longest frame” (`frames.longest`).
  Note: “The first number has not changed since the top of the page.”
- **Visual / Built from:** as H2.
- **Numbers:** build fallbacks `fact:home-js`, `fact:home-js-later`, `fact:home-first-image`. No number is typed
  into the copy of this section.
- **Fallback:** build facts without JS. Under reduced motion the visible-tier scenes did not load, so the live
  tiles truthfully show “0 scenes loaded”; the note is replaced by “Reduced motion is on, so no scene loaded.”
- **Proof:** `page.js.initial` here equals the same tile in H2. `tests/e2e/meter.spec.ts` asserts that.

#### H16 · `cta` (type `cta`, `start-project`)

- **Copy** (`content/shared/ctas.json`): heading “Start from the starter.” Text: “Clone it, run pnpm dev and
  replace the content.” Label: “How to start”. Route `page:contact`.
- **Built from:** `Cta.astro`. No change.

### 3.2 The ladder (`content/pages/work/{hu,en}.json`, key `page:work`)

Title “The ladder”. SEO: “Six setups from one .html file to a full-stack framework. Start on the lowest rung
that covers the job and climb only when a named need forces it.”

| # | id | Type | Job and copy |
| --- | --- | --- | --- |
| L1 | `intro` | `text` (first) | h1 “The ladder”. Lede: “Start on the lowest rung that covers the job. Climb only when a need with a name forces you. Each rung adds capability and a cost that stays.” |
| L2 | `grid` | `work-grid` | The six rungs as cards, in rung order, each with its drawn cover, title, summary and the “Framework JavaScript” fact |
| L3 | `not-reasons` | `ledger` | Heading “Not reasons to climb”. Rows in `copy-en.md` §4. Proof line per row points at where this site does it without a framework |
| L4 | `jobs` | `ledger` | Heading “Common jobs”. Eleven rows, job → rung → why, from spec “Common jobs, from simplest to most complex” |
| L5 | `shared` | `ledger` | Heading “What every rung shares”. Five rows: content, schemas and `lib/`, tokens, CSS, the kit. From spec “Climbing the ladder without lock-in” |
| L6 | `combine` | `text` | Heading “Rungs combine”. “A product can run its marketing site on rung 2 and its app on rung 4 or 5 under one domain. A CMS is a separate decision. It earns its place when many non-technical people edit daily, when content feeds several apps, or when approvals and audit trails are required.” |
| L7 | `cta` | `cta` | `start-project` |

- **Numbers:** per card, from the rung's `meta.json` facts (section 3.3). No other numbers.
- **Visual:** existing content-page layout. The grid's covers settle into their crop on a CSS `view()` timeline
  (existing `site-scroll-fx`).
- **Fallback:** all in normal flow.
- **Proof:** L3 rows link to the sections that do each thing on rung 2. The page itself ships no scene code
  (isolation test) and stays under the 25 KB `content` budget.

### 3.3 Rung pages (`content/works/<id>/{meta.json,hu.mdx,en.mdx}`)

Six items on the case-study template. Body copy for all six is in `copy-en.md` §2.

**Shape of every rung page**

1. Header (layout): title, summary, facts list. Facts change from Client / Year / Services to three rung facts:
   “Rung”, “Framework JavaScript sent”, “Adds”. They come from a new optional `facts` array in `meta.json`
   (task B2). `client`, `services` and `year` become optional and are unused here.
2. Cover: a drawn cover, not a photograph. New `RungCover.astro`: an inline SVG staircase of six steps, the
   current step filled in `--color-mark`, with the rung number set in Inter at poster weight. 3:2, same frame as
   today's covers, about 0.4 KB of markup, no image request. `meta.cover` becomes optional; when absent and
   `meta.rung` is set, the card and the page head render `RungCover`.
3. Body (MDX, allow-listed components only): `## What it adds`, `## What it costs`, `## Use it when`,
   `## Step up when`, `## What you keep when you move`, `## In this repository`.
4. CTA (layout, `start-project`).

**Per rung**

| id | Title (EN) | Framework JavaScript fact | Source of the number | In this repository |
| --- | --- | --- | --- | --- |
| `html` | One .html file | None | by definition; three-ways: 0 KB JS, 3.3 KB total (spec) | `code/tests/boundary/standalone.html` runs the kit with no build |
| `vite` | HTML + Vite | None. Not measured here | none; the page says so | “Not used here; experiments live in a separate Vite project” (spec, ladder table) |
| `astro` | Vanilla + Astro | 0 KB measured | spec three-ways; `fact:home-js`, `fact:contact-js` | this site; `code/src/` is the only folder that imports Astro |
| `islands` | Astro + islands | 58 KB (React + React DOM), only on island pages | spec Appendix A, “Library sizes” | `code/scripts/guard.ts` allows islands only where a decision record names them |
| `app` | Framework app | The framework on every screen. Not measured here | none; the page says so | out of scope; a separate project |
| `fullstack` | Full-stack framework | 114 KB on every page of our Next.js test | spec Appendix A; Bench for the 3D case | `bench/3d-scroll/next` runs the chair section unchanged in Next.js |

- **Rung 2 (`astro`) carries the interaction-tier proof.** Its body includes
  `<Scene id="ink-reveal" load="interaction" media="paper-stack" />` under “What it costs”, with the sentence
  “Nothing 3D loads on this page until you press the button.” This keeps the existing isolation test meaningful
  (“the case study fetches its scene only after the button is pressed”) and it is the test sample for the
  template (`work:astro` replaces `work:forma` in `tests/e2e/helpers.ts`).
- **Fallback:** poster and a still on request under reduced motion (existing interaction-tier behaviour).
- **Proof:** on `astro`, the scene meter under the scene shows 0 bytes until the press, then the bill. On the
  others: the page weighs what the `case-study` row of the budget report says (`fact:case-js`).
- **`meta.json` for all six:** `status: "published"`, `theme: "paper"`, `order` = rung number, `rung` = rung
  number, `sourceLocale: "hu"`, `featured: false`.

### 3.4 How it works (`content/pages/how/{hu,en}.json`, key `page:how`)

Title “How it works”. SEO: “Where content, design tokens, behaviour and the build step live, how code is loaded
per section, and which checks fail the build.”

| # | id | Type | Job and copy |
| --- | --- | --- | --- |
| W1 | `intro` | `text` (first) | h1 “How it works”. Lede: “Content, design and behaviour are plain files. One folder knows about Astro. Checks decide what ships.” |
| W2 | `folders` | `ledger` | Heading “Where things live”. Ten rows from `code/AGENTS.md` (“Where things live”): `content/`, `schema/`, `lib/`, `tokens/`, `styles/`, `elements/`, `motion/`, `scenes/`, `engines/`, `src/`. The proof line of `src/` reads “The only folder that may import Astro. ESLint enforces it.” |
| W3 | `tiers` | `ledger` | Heading “When code loads”. Four rows from spec “Loading tiers”: Shell, Page, Near viewport, On interaction. Text in `copy-en.md` §5 |
| W4 | `checks` | `ledger` | Heading “What fails the build”. One row per check with its command: budgets (`pnpm budget`), translations (`pnpm i18n:status`), import boundaries (`eslint`), asset isolation (`tests/e2e/isolation.spec.ts`), accessibility (`tests/e2e/a11y.spec.ts`), CSP (`tests/e2e/csp.spec.ts`), screenshots (`pnpm shots`), Lighthouse (`pnpm ci:local`), valid HTML, fonts, facts (`scripts/check-facts.ts`). Last row: “Every check has a fixture that proves it fails on broken input.” with `fact:fixtures` |
| W5 | `risks` | `ledger` | Heading “Risks, and the structure that answers each”. Six rows, text in `copy-en.md` §6. Each row: risk → structural answer → the file or check that enforces it |
| W6 | `editors` | `text` | Heading “People who don't use git”. “A git-backed form editor such as Pages CMS can write to the same files, and every save becomes a commit. The starter does not ship one. Add it when someone outside the dev team edits content.” (spec, “Open decisions”: form editor at launch) |
| W7 | `leave` | `text` | Heading “Leaving Astro”. “Rewrite src/ and astro.config.ts. Content, schemas, tokens, CSS, elements, motion and scenes move unchanged. The chair section of this starter already runs in a Next.js app.” `more` link → `work:fullstack` |
| W8 | `cta` | `cta` | `start-project` |

- **Numbers:** `fact:fixtures` only.
- **Visual:** ruled ledgers, paths set in the mono stack as `<code>`. No scene, no meter except the live
  `figures` strip is **not** used here: the page proves its claim by weighing what the budget report says.
- **Fallback:** all in normal flow.
- **Proof:** every path in a ledger exists (`scripts/check-facts.ts` checks `ref` paths exist in the repository).

### 3.5 Benchmarks (`content/pages/benchmarks/{hu,en}.json`, key `page:benchmarks`)

Title “Benchmarks”. SEO: “Every number on this site with its source, its method and its limits: page weight,
Lighthouse, the same page built three ways and the 3D scroll benchmark.”

| # | id | Type | Job and copy |
| --- | --- | --- | --- |
| M1 | `intro` | `text` (first) | h1 “Benchmarks”. Lede: “Every number on this site, with its source file, its method and its limits. Lab numbers are labelled lab. Live numbers are yours.” |
| M2 | `templates` | `figures` (static + one live tile) | Heading “The starter's templates”. Tiles: home JS (`fact:home-js`, budget 60), case study JS (`fact:case-js`, 60), content page JS (`fact:content-js`, 25), contact JS (`fact:contact-js`, 10), CSS on every page (`fact:shared-css`, 10), CSS per page (`fact:page-css`, 30), first image (`fact:home-first-image`, 150), Lighthouse performance (`fact:lighthouse-perf`, “99–100”), home LCP (`fact:home-lcp`, budget 2.0 s). One live tile: “This page's JavaScript, in your browser” (`page.js.initial`). Note: “Simulated mobile, median of five Lighthouse runs, served with brotli like a CDN.” |
| M3 | `three-ways` | `compare` | As H7, with all six columns of the spec table (adds Lighthouse performance and LCP). Note adds: “The three test pages are not in this repository. Method: spec, Appendix A.” |
| M4 | `object` | `turntable` + meter | Heading “The test object”. Caption “One chair: 6,002 triangles, one texture, one draw call”. Alt: “A lounge chair in bent walnut plywood with a swept back and splayed runners, on a plain studio plate.” Scroll turns it once. Scene meter below. One line of honesty under it: “The published benchmark measured the first version of this chair, with 9,176 triangles.” (until task C3 re-runs the benchmark; then delete the line) |
| M5 | `load` | `compare` | Heading “One chair, two stacks: loading”. Rows from Bench “Loading”: JS, HTML, CSS, GLB, texture, poster, font, total (transferred KiB), requests, first draw |
| M6 | `motion` | `compare` | Heading “In motion”. Rows from Bench “Scroll”: p95 frame interval at 1× and 4× CPU, script time, heap, missed slots |
| M7 | `fair` | `ledger` | Heading “Where Next.js did as well or better”. Rows: 14 requests against 16; the same first contentful paint (751 ms on mobile); a run-to-run LCP spread of 0.5 ms against 374.7 ms; the same frame pacing. All from Bench |
| M8 | `libraries` | `ledger` | Heading “What libraries weigh”. Rows from spec Appendix A “Library sizes”: Lenis 5.5 KB, GSAP core 24.6 KB, React + React DOM 58.0 KB, Three.js minimal scene 107.8 KB, Rive canvas-lite 355.9 KB, Spline runtime 1,760.2 KB; and from `code/docs/decisions/0009-chair-turn.md`: OGL parts used 11,679 bytes |
| M9 | `limits` | `ledger` | Heading “Method and limits”. Rows: machine and versions (Bench “Method”); “Lab figures with sample content”; “One desktop GPU; no real phones, no field data”; “Five runs describe this run, not the field”; “Small differences near one 60 Hz refresh are noise”. Proof line: paths to `bench/3d-scroll/README.md` and `bench/3d-scroll/results/` |
| M10 | `cta` | `cta` | `start-project` |

- **Fallback:** tables and build facts without JS; the chair's poster in flow under reduced motion (existing).
- **Proof:** M2 values are compared with `.astro/budget-report.json` on every `pnpm test:site`; M5 and M6 values
  with `code/src/lab/benchmarks/3d-scroll.json`. The page is the one `content` page with a scene: the isolation
  test learns that from the content (section 8).

### 3.6 Contact (`content/pages/contact/{hu,en}.json`)

One `contact` section (unchanged type). No meter, no scene.

- Heading: “Start here.”
- Paragraphs: “The starter is the code/ folder of the repository. You need Node 24 and pnpm 10.” and “Run pnpm
  install, then pnpm dev. Replace the files in content/ with your own.”
- Email: **owner to supply** (question Q3). `address`: omit.
- SEO: “How to start a site from the Paperweight starter, and where to write if you have a question about it.”
- **Proof:** this page is the lightest template: `fact:contact-js` against a 10 KB budget, and no request for
  scene or motion code (isolation test). The Benchmarks page points here as the example.

### 3.7 New section types (spec for the builder)

All six are static HTML plus scoped CSS, added by the recipe in `code/AGENTS.md` (“Add a section type”): schema in
`schema/page.ts`, component in `src/components/sections/`, a case in `Sections.astro`, a case in
`lib/markdown.ts`, an entry in `/_specimen`, a line in `code/AGENTS.md`. All sizes are estimates in brotli KB.

| Type | Schema (strict) | Renders | JS | CSS | Why it is worth it |
| --- | --- | --- | --- | --- | --- |
| `figures` | `heading` ≤ 90, `intro?` ≤ 240, `note?` ≤ 240, `items[2..9]` of `{ label ≤ 60, fact?: Id, live?: LiveKey, budget?: BudgetRef }` (at least one of `fact`, `live`) | `<dl>` of tiles inside `<site-meter scope="page">` when any item has `live` | 0 (the meter is separate) | 0.4 | The site's promise is numbers. One component shows build and live figures in the same frame |
| `multiply` | `heading`, `works { label, text }`, `breaks { label, text }`, `pages: int 2..60`, `languages: int 2..4`, `byHand ≤ 160`, `shared ≤ 160`, `fact?: Id` | Two columns of copy; a grid of `pages × languages` glyphs; one template glyph | 0 | 0.5 | The 80-files argument is a picture. It needs to be seen as 80 things |
| `compare` | `heading`, `intro?`, `series[2..3]` of `{ label ≤ 30 }`, `rows[1..10]` of `{ label ≤ 60, facts: Id[] }` (one fact per series), `note? ≤ 320`, `more?: { route, label }` | Bar groups (SVG rect widths in %, own scale per row) + a `<table>` | 0 | 0.5 | Three benchmark concepts reuse it: three ways, chair loading, chair in motion |
| `path` | `heading ≤ 60`, `intro ≤ 240`, `scene: Id`, `steps[3..8]` of `{ work?: Id, title ≤ 40, text ≤ 120, figure ≤ 60, value: number, open?: boolean }`, `caption ≤ 200`, `alt ≤ 180`, `more?`, `meter?: boolean` | `<site-pin>` with a sticky stage: `<site-scene>` (poster in the HTML) and an `<ol>` of steps | 0 new (uses `site-pin`, `site-scene`) | 0.6 | The ladder is the centre of the site and the 3D proof at once |
| `ladder` | `heading`, `intro ≤ 240`, `questions[1..6]` of `{ text ≤ 120, work: Id }`, `otherwise: Id`, `rungs: Id[]` (work ids, in rung order), `notReasons? { label, items[] }`, `yes`, `no`, `reset` (labels) | A `<form>` of radio pairs and a staircase list of links to rung pages | 0 | 0.7 | Rebuilds the dropped diagram without a script, which is the argument of the ladder itself |
| `ledger` | `heading ≤ 90`, `intro?`, `rows[1..12]` of `{ term ≤ 80, text ≤ 320, proof? ≤ 160, ref?: string (repository path), to?: RouteKey, anchor?: Id }` | A ruled `<dl>`; `ref` renders as `<code>` (linked to the repository when `site.repo` is set, Q3) | 0 | 0.3 | One plain list type carries values, risks, checks, folders, jobs and limits |

Existing types that change (task B2):

- `rail`: `steps[].media` becomes optional; new `steps[].code?` (≤ 80 characters, rendered in `<pre><code>`). A
  step needs `media` or `code`.
- `text`: `studioLink: boolean` becomes `more?: { route: RouteKey, label: string ≤ 40 }`.
- `scene`, `turntable`, `statement`, `ladder`, `multiply`: optional `meter` (section 4.4).
- `LiveKey` is a closed enum (section 4.2); `BudgetRef` is `home.js | content.js | contact.js | case-study.js | css | lcpImage`,
  resolved from `budgets.json` at build so a budget is never typed into content.

**New scene `stepping-stones`** (`pnpm scene:new stepping-stones --engine=ogl`)

- **Intent:** the complexity ladder as six stones; scroll walks the camera along them.
- **Geometry:** procedural, built on mount, spread over frames so no frame runs over 50 ms: six rounded slabs
  (superellipsoid, about 1,200 triangles each), six blocks on top with heights from `data-values`
  (`0,0,0,58,58,114`, written by `Path.astro` from the steps' `value`), a ground sheet, six contact-shadow quads.
  About 9,000 triangles, eight draw calls. No model file and no texture: zero asset bytes.
- **Look:** paper-white slabs, vermilion blocks (`--color-mark`, read from the computed style so themes still
  work), analytic lighting in the style of `scenes/chair-turn/look.js` (broad left key, fill, satin highlight).
  A hatched top for `open` steps. Depth and MSAA on, like the chair.
- **Motion:** subscribes to `site-pin:progress` on its nearest pin while playing; reads the inline `--p` on
  resume. Camera path: overview at 0, then one stop per stone, eased between stops, a slight orbit. Draws only
  when progress or size changes. No private loop, no damping, no autoplay.
- **Contract:** as `code/docs/engine-contract.md`. `scene.json`: `engine: "ogl"`, `assets: {}`, `poster: null`
  (the poster is slot markup, as with the chair), `reducedMotion: "poster"`, `heavy: true`. Implements the new
  optional `stats()` (section 4.3).
- **Poster:** `public/stones/poster.webp`, 1600 × 900, captured from the scene's own first draw at progress 0
  by `scripts/stones-poster.mjs` (adapted from `scripts/chair-poster.mjs`, same pixel-error check). Target
  ≤ 40 KB. This is a capture of the site's own output, not a generated image.
- **Weight estimate:** 16–18 KB activated (OGL parts 11.7 KB per `docs/decisions/0009-chair-turn.md`, plus about
  5 KB of scene code). Cap in `budgets.json`: `"stepping-stones": { "activated": 25 }`, the same cap as the chair.
  Record the measured figure in `scenes/stepping-stones/README.md`.
- **Why it is worth it:** it is the only new engine code on the site, it carries the central idea, and its bill
  is printed under it.

---

## 4. The live-proof system

Small, honest, and off by default: one element, one helper module, one content file, one check.

### 4.1 Build facts: `content/shared/facts.json`

One place for every number the site prints (principle 3 of the spec: one place per fact).

```json
{ "items": [
  { "id": "home-js", "value": 5.6, "unit": "KB", "asOf": "2026-12-21",
    "source": "docs/architecture-final.md#appendix-a-measurements-and-browser-support",
    "check": "budget:home.js",
    "label": { "hu": "…", "en": "JavaScript before first interaction, home" } }
] }
```

- `value` is a number; optional `text` overrides the display (for a range such as “99–100”).
- `source` is a path in this repository, optionally with an anchor. The site prints it under the number.
- `check` is optional and machine-readable: `budget:<template>.<js|jsLater|css|lcpImage>`, `budget:sharedCss`,
  `budget:scene.<id>`, `bench:<json path>` (into `src/lab/benchmarks/3d-scroll.json`), `count:fixtures`,
  `count:routes`, `count:sectionTypes`, `count:scenes`.
- `scripts/check-facts.ts`:
  - in `pnpm check`: every `source` and every ledger `ref` exists; every fact used by a section exists; every
    fact is used;
  - in `pnpm test:site`: every fact with a `check` equals the measured value (tolerance 0.05 KB for budget
    facts, exact for counts and bench values). A stale number fails the build.
  - New fixture `stale-fact` proves it fails (the rule for every check in this repository).
- Facts without a `check` (Lighthouse medians, three-ways figures, library sizes) are lab records. They carry
  `asOf` and a source, and the site prints both.

The full list of facts and their sources is in `copy-en.md` §7.

### 4.2 Page meter: `<site-meter scope="page">`

Used by `figures` sections with `live` items (home H2 and H15, Benchmarks M2).

| Live key | Browser API | Shown as |
| --- | --- | --- |
| `page.html` | `PerformanceNavigationTiming.encodedBodySize` | KB |
| `page.js.initial` | Resource Timing entries, scripts that started before the earliest of: the first input (`first-input` entry, buffered), the first `scroll`, the first scene start (`site-scene:start` mark) | KB |
| `page.js.later` | scripts that started after it. The build draws the same line: dynamic imports are `jsLater` | KB |
| `page.css`, `page.img`, `page.font` | Resource Timing by `initiatorType` and file extension | KB |
| `page.total`, `page.requests` | sum and count of the above plus the document | KB, count |
| `paint.fcp` | `paint` entry `first-contentful-paint`, minus `activationStart` when the page was prerendered | ms |
| `paint.lcp` | `largest-contentful-paint` observer, where `PerformanceObserver.supportedEntryTypes` lists it | ms |
| `scenes.count` | `performance.getEntriesByName('site-scene:load')` (User Timing measures written by `site-scene`) | count and a list |
| `frames.longest` | `long-animation-frame` observer; else `longtask`; else not shown | ms |

Rules:

- **Bytes are the compressed body, `encodedBodySize`**, the same whether the file came over the network or from
  the HTTP cache, so a repeat visit shows what the page loaded instead of 0. `transferSize` 0 marks a cache hit,
  and the tile's note counts them (“16 files · 16 from your cache”). Safari reports 0 for both sizes on a cache
  hit: same-origin files are then sized from `dist/meter-sizes.json`, which `scripts/meter-sizes.ts` writes after
  the build (brotli 11, as the budgets measure), and the note says the size came from the build. The list is
  fetched only when needed and left out of the counts. A cross-origin file without `Timing-Allow-Origin` is left
  out of the sum and the note adds “1 not reported”. (Until 21 December 2026 the tiles summed `transferSize`: on a
  reload in Safari every tile read 0 KB.)
- **`files: true`** on the section adds a table of every file the page loaded: name, type, size, network or cache,
  and when it was requested. Its code loads only when the table is opened, and then appears in it.
- **Updates** come from one buffered `PerformanceObserver` for `resource`, `paint` and User Timing. The element
  writes text at most once per second and only while it is on screen. It is not a live region.
- **Formatting** uses `Intl.NumberFormat(document.documentElement.lang)`, so Hungarian gets a decimal comma.
- **No count-up, no easing, no rounding in our favour.** One decimal for KB, whole milliseconds.

### 4.3 Scene meter: `<site-meter for="scene">`

Used under `path`, `scene`, `turntable` and MDX `<Scene>` when `meter` is set. A small `<dl>` under the figure.

| Row | Source | Text when it cannot be measured |
| --- | --- | --- |
| Loaded | User Timing mark `site-scene:start`, shown as seconds after first contentful paint, with the trigger (“near the viewport” or “on press”) | “Not loaded yet” / “Reduced motion is on: not loaded” / “This browser has no WebGL 2: not loaded” |
| Code over the network | Resource Timing entries with `initiatorType` `script`, `fetch` or `other` that started between `site-scene:start` and `site-scene:frame`; listed by file with the cached rule above | “Already in your browser: 0 KB” |
| First frame | measure from `site-scene:code` (module evaluated) to `site-scene:frame` (mount resolved) | row hidden |
| Frames | scenes with `stats()`: draws since load (“It draws only when you scroll”). Other scenes: 95th-percentile interval on the shared ticker over the last five seconds of play, and the count of frames over 50 ms | “Paused” while the scene is paused or off screen |
| Longest frame while loading | `long-animation-frame` entries inside the load window, with script time attributed to the scene's chunk where `scripts[].sourceURL` matches | “Not reported by this browser” (Firefox and Safari today) |
| At build | the scene's fact (`budget:scene.<id>`) and its cap | always shown |

Changes to the kit (all small, all in task B3):

- `elements/site-scene.js` writes four User Timing marks with `detail: { id }` (`start`, `code`, `frame`,
  `shown`) and one measure `site-scene:load`. About 0.15 KB. The marks are useful in DevTools on any project, so
  they stay in the starter.
- `scenes/contract.d.ts` gains optional `stats?(): { draws: number }`. `stepping-stones` and `chair-turn`
  implement it by counting their own draw calls. `docs/engine-contract.md` gets one row.
- The meter imports `motion/ticker.js` only after `site-scene:ready` (the module is already loaded by then) and
  subscribes only while the scene has `data-playing`. It never starts a loop of its own.

**Honest limits, printed on the Benchmarks page (M9):** `requestAnimationFrame` intervals describe the main
thread, not the GPU. The load window can include a request another section started at the same moment; the
meter then lists it by file name and the reader can see it. Resource sizes on the reader's network differ from
the budget report, because a host may compress at a different level than brotli 11; the tile shows both.

### 4.4 Static meter lines (`meter: "css"`)

For CSS-only sections (`statement`, `multiply`, `ladder`). One sentence rendered at build, for example
“JavaScript for this effect: 0 bytes.” It is not measured live (there is nothing to measure). It is true by
construction and held by tests: the section component has no `<script>`, and `tests/e2e/isolation.spec.ts`
gains one assertion per such section that scrolling it through the viewport triggers no request.

### 4.5 Budget, CSP and privacy

- **Weight:** `motion/probe.js` (collecting) + `elements/site-meter.js` (rendering) ≤ 3 KB together; target
  2 KB. Each file stays under the 150-line guideline. A unit test (`tests/unit/meter-size.test.ts`) brotli-
  compresses both and fails over 3 KB. The meter is a page-tier script: it counts towards “JavaScript before
  interaction” and loads only on pages that have a `live` item or a `meter` flag. Contact, the ladder, How it
  works and five of the six rung pages never load it.
- **Timing:** the element sets up after `arrival()` and reads buffered entries when the browser is idle. It adds
  no work before first paint.
- **CSP:** a same-origin module script, no inline script, no `eval`, no network request, no `connect-src` use.
  It writes with `textContent` and `style.setProperty()` on its own bars (CSSOM, as `site-pin` does), never a
  `style` attribute. `tests/e2e/csp.spec.ts` runs with the meter active.
- **Privacy:** nothing leaves the browser. No storage, no beacon. The intro line says so.
- **The meter weighs itself:** its own files are part of `page.js.initial`, and the Benchmarks page lists it:
  “The meter on this page: `fact:meter-js`.”

### 4.6 What makes it honest

1. Two labels only, never mixed in one number: “your browser, now” and “lab” or “build” with a date and a file.
2. A value that cannot be measured says why in words. It never falls back silently to a nicer number.
3. Screenshots mask live values (`[data-live]`) and no code path checks for automation. The test suite proves
   the values instead: it compares each live tile with the page's own `performance.getEntries()`.
4. The meter never hides a bad result. A long frame on a slow phone is printed like any other number.

---

## 5. Hero

**Kept:** `Hero.astro` unchanged (masthead grid, name sized by `--masthead` and container width, lede column,
scene ratios 4:5 / 1.8 / 2.4), the `fluted-glass` scene and its pause control, the arrival choreography (words
rise 45 ms apart), Inter Variable at masthead weight, the mark in the header.

**New copy**

| Field | EN | Limit |
| --- | --- | --- |
| `heading` | Paperweight | ≤ 8 words (`DESIGN.md`) |
| `lede` | A starter for websites that send plain HTML. This page is the demo, the code and the test. | 88 of 240 characters; four lines in the 26ch column, like today's |
| Page `title` | A starter that sends plain HTML | browser tab: “A starter that sends plain HTML · Paperweight” |

**Does the current image (`fold`) still fit?** Partly. It is a sheet of vermilion paper folded into a loop, seen
through reeded glass. It fits the name (paper, a desk, weight) and the look. It does not say anything about the
new story, and it was made for a studio that does not exist any more. It is also the most tuned asset in the
starter: 50.3 KB AVIF and a home LCP of 1.88 s against a 2.0 s budget (spec Appendix A).

**Recommendation:** ship the rebuild with `fold`. It costs nothing, keeps the README banner true and keeps the
tightest budget on the site untouched. Replace it later with the brief below, as its own change with its own
Lighthouse run (Q2).

**Replacement brief (do not generate without the owner's say-so)**

- Subject: six sheets of heavy vermilion paper, each folded into one step, set in a row that rises from left to
  right like a staircase, on the same pale concrete desk. A small clear glass paperweight rests on the third
  step. Nothing else on the desk.
- Framing: 2:1 source at 1774 × 887 or larger, the staircase in the right two thirds, focal point at about
  (0.66, 0.5) as today, so the 4:5 phone crop keeps steps two to four and the paperweight.
- Light: daylight from the left, soft shadow to the right, matte paper, no gloss. Same palette as `fold`: warm
  near-white, concrete grey, one vermilion.
- Must survive: reeded glass distortion (broad shapes, no fine text), an AVIF at 1600 px under 60 KB.
- Alt (EN): “Six sheets of vermilion paper folded into steps that rise from left to right, with a glass
  paperweight on the third.”

---

## 6. Values and philosophy

Six values. Each is stated on the home page (H14) in one or two sentences and proved by a section or a file.

| # | Term | Text (EN, final) | Proof line |
| --- | --- | --- | --- |
| 1 | Platform first | HTML and CSS do the job before a library does. A library comes before a framework. | Four effects on this page run on 0 bytes of JavaScript → `#what`, `#eighty`, `#questions`, `#ship` |
| 2 | Files are the source | Content, tokens and behaviour are files in git. Agents and people edit the same files, and each fact is stored once. | Every page has a Markdown twin at the same URL plus .md; every number on this site lives in `content/shared/facts.json` |
| 3 | Pay per section | A page loads the code its sections use, when they need it. Heavy code never loads before first paint. | The bills under the stones and the shader → `#stones`, `#effect`; `tests/e2e/isolation.spec.ts` |
| 4 | Checks, not promises | A budget, a missing translation or a broken boundary fails the build. Every check has a fixture that proves it fails. | `fact:fixtures` fixtures in `code/tests/fixtures/cases.ts`; `code/budgets.json` |
| 5 | Climb for a named need | Start on the lowest rung that covers the job. A step up needs a reason someone wrote down. | `#stones`, `#questions`; `code/docs/decisions/` |
| 6 | Stay replaceable | Only one folder knows the build tool. The kit runs with no build at all. | `code/tests/boundary/standalone.html`; `bench/3d-scroll/next` |

The site's own rule, stated once on the Benchmarks page (M1) and applied everywhere: **measured, never staged.**

---

## 7. Budgets

No budget is raised. One scene cap is added.

| Budget (`code/budgets.json`) | Today (spec Appendix A) | Estimate after the rebuild | Limit |
| --- | --- | --- | --- |
| Home, JavaScript before interaction | 5.6 KB | about 8 KB (+ meter ≤ 3 KB; no other new page script) | 60 KB |
| Home, CSS | 8.5 KB | about 12 KB (six new section types, about 3.3 KB) | 30 KB |
| CSS on every page | 3.6 KB | unchanged (new CSS is scoped to components) | 10 KB |
| Home, first image | 50.3 KB | unchanged (`fold` stays) | 150 KB |
| Content template JS (ladder, how) | 1.7 KB | about 1.7 KB | 25 KB |
| Content template JS (benchmarks: pin, scene element, meter) | none | about 7 KB | 25 KB |
| Case study JS | 4.2 KB | about 4.2 KB; rung 2 adds the meter: about 7 KB | 60 KB |
| Contact JS | 1 KB | unchanged | 10 KB |
| Scene `stepping-stones`, activated | new | 16–18 KB | **new cap: 25 KB** |
| Scenes `fluted-glass`, `dither-develop`, `ink-reveal`, `chair-turn` | 13.7–15.5 KB | unchanged | 45, 45, 45, 25 KB |
| Scene `halftone-print` | in the registry | no page uses it; it stays in the kit and the shader lab | 45 KB |

Decision record: write `code/docs/decisions/0011-dogfood-site.md` (the demo content is the site about the
starter; facts file and check; live meter; the `stepping-stones` scene and its cap). A new scene cap is not a
budget increase, but the record keeps the reasons in one place.

Home is a long page: sixteen sections, three scenes, two pins. Only one heavy scene animates at a time (existing
rule in `site-scene`).

---

## 8. Risks, tests and baselines

**Risks**

| # | Risk | Answer |
| --- | --- | --- |
| R1 | Home LCP is 1.88 s against 2.0 s. More CSS in the head could push it over | The hero and its image do not change. Re-run Lighthouse CI after task C1; if LCP moves, cut CSS from the first screen before touching the budget |
| R2 | Live values make screenshots and tests flaky | Shots mask `[data-live]`. Under reduced motion (the shots' mode) no visible-tier scene loads, so scene meters show their fixed build rows |
| R3 | The meter becomes staging by accident (rounding, hiding, easing) | Section 4.6 rules; `meter.spec.ts` compares printed values with `performance.getEntries()` |
| R4 | Numbers go stale after the rebuild changes the weights | `check-facts.ts` fails `test:site`; task C3 re-measures and updates `facts.json`, `README.md` and nothing in the spec's dated tables |
| R5 | The benchmark describes a chair that no longer matches the one shown (9,176 against 6,002 triangles) | The page says so (M4). Task C3 re-runs `bench/3d-scroll` on the current chair; then the line goes |
| R6 | Four navigation items overflow the header at 320 px, worse in Hungarian | The a11y overflow test runs at 320, 768, 1280 and 1920 px. If it fails, shorten labels (“Mérések” → keep; “How it works” → “How”) before changing the header |
| R7 | `:has()` and view-timeline CSS in three new sections behave differently in Firefox and WebKit | `pnpm ci:local` runs both. Each section's rest state is the no-timeline state, already the rule in `code/AGENTS.md` |
| R8 | The stones scene generates geometry on the main thread and makes a long frame | Build it in chunks across frames (engine contract: no frame over 50 ms). The scene meter prints the longest frame, so a regression is visible on the page |
| R9 | Hungarian is the source language, but this copy was written in English | Write `hu` first from this EN, then `en` with its `sourceHash`; lock after the owner approves (section 10) |
| R10 | Old demo URLs (`/hu/munkak/…`, `/hu/studio/`…) stop resolving | Optional: add redirects in `lib/hosting.ts`, run `pnpm hosting` (task C4). It is a demo; a 404 per language already exists |

**Tests that change**

| File | Change |
| --- | --- |
| `tests/e2e/helpers.ts` | `sample('case-study')` uses `work:astro` instead of `work:forma` |
| `tests/e2e/isolation.spec.ts` | Derive the pages that may fetch scene code from the content (a `hero.scene`, `scene`, `path` or `turntable` section) instead of “everything except home”. Benchmarks is then allowed its chair and nothing else. Add: CSS-only sections trigger no request. Keep: the case study fetches `ink-reveal` only after the press |
| `tests/e2e/turntable.spec.ts` | The chair moves from `/en/` and `/hu/` to the Benchmarks URLs. “The interaction scene on Forma does not load the chair” becomes rung 2 |
| `tests/e2e/motion.spec.ts` | Remove “the studio print pins” and the pinned-photo and gallery selectors (no page has them). Rename “process rail”. Marquee, statement and rail tests stay as they are |
| `tests/e2e/scene.spec.ts` | Unchanged in logic; runs against `work:astro` |
| `tests/e2e/a11y.spec.ts` | “studio grid” test points at the ladder index; axe now covers three new templates' worth of sections |
| `tests/e2e/css.spec.ts` | Home selectors stay valid (`.marquee`, `.rail .track`, `.statement`) |
| New `tests/e2e/path.spec.ts` | Modelled on `turntable.spec.ts`: poster first, real draws across the sticky span, reduced motion, no WebGL 2, steps readable in flow |
| New `tests/e2e/meter.spec.ts` | Live tiles equal the page's own entries; build values without JS; cached and unreported wording; H2 and H15 agree; no request leaves the page |
| New `tests/e2e/ladder.spec.ts` | Keyboard only: answer the questions, the right rung link is highlighted; reset works; works with JS off |
| `tests/unit/routes.test.ts` | New paths (`/hu/letra/vanilla-es-astro/`, `/en/ladder/vanilla-and-astro/`) |
| New `tests/unit/meter-size.test.ts`, `tests/unit/facts.test.ts` | Meter ≤ 3 KB; facts schema and lookups |
| `tests/fixtures/cases.ts` | Every fixture that names `content/works/forma`, `forma-arculat`, `forma-detail`, `forma-cover` or the string “Kiemelt munkák” moves to `content/works/astro` and a string that exists in the new home. Add `stale-fact`. The fixture count changes, and `fact:fixtures` follows because it is counted |
| `lighthouserc.json` | URLs: `/hu/`, `/hu/letra/`, `/hu/letra/vanilla-es-astro/`, `/hu/meresek/`, `/hu/kapcsolat/`, `/en/`. Pattern for the 0.95 floor: `/(letra|ladder|mukodes|how-it-works|kapcsolat|contact)/`. Benchmarks has a scene below the first screen: hold it to 0.95 as well and see |
| `tests/boundary/standalone.html` | Add `stepping-stones` to what it mounts with no build |

**Screenshot baselines** (`tests/shots/templates.spec.ts-snapshots/`, named by `templates.spec.ts`)

- Regenerate: `home-*`, `content-*` (the ladder index), `case-study-*` (now rung 2), `contact-*`: 16 files.
- New: `how-*`, `benchmarks-*`, and the five other rungs `html-*`, `vite-*`, `islands-*`, `app-*`, `fullstack-*`: 28 files.
- Delete: `soma-*`, `tempo-*`, `studio-*`: 12 files.
- `templates.spec.ts`: `work:forma` → `work:astro`; add `mask: [page.locator('[data-live]')]`.
- Run `pnpm shots --update-snapshots` once, at the end. A person reviews the 44 images.

---

## 9. Build plan

Three stages. Stage A changes no behaviour of the current site. Stage B adds parts next to the current content.
Stage C swaps the content and the tests in one go, because content and tests cannot go green separately.

Every task ends with `pnpm check`. Tasks that say **build** also run `PUBLIC_PREVIEW=1 pnpm build` and look at
`/_specimen`. Tasks that say **site** also run `pnpm build && pnpm test:site`.

| # | Task | Files | Done when |
| --- | --- | --- | --- |
| A1 | Decision record 0011 | `code/docs/decisions/0011-dogfood-site.md` | It names the facts file, the meter, the new scene and its cap; `pnpm check` |
| A2 | Facts: schema, loader, check, fixture | `schema/shared.ts`, `schema/index.ts`, `lib/content.ts`, new `lib/facts.ts`, new `content/shared/facts.json` (first entries from `copy-en.md` §7), new `scripts/check-facts.ts`, `scripts/check.ts`, `scripts/test-site.ts`, `tests/fixtures/cases.ts` (`stale-fact`), `tests/unit/facts.test.ts` | `pnpm check`; `pnpm test:fixtures stale-fact` fails the planted number and passes clean |
| B1 | Section types `ledger`, `figures` (static), `compare` | `schema/page.ts`, new `src/components/sections/{Ledger,Figures,Compare}.astro`, `Sections.astro`, `lib/markdown.ts`, `src/pages/[specimen].astro`, `code/AGENTS.md` | **build**; specimen shows each type on both themes with long Hungarian words; axe clean on the specimen |
| B2 | Changes to existing types: rail `code`, text `more`, work `facts` / `rung` / optional `cover`, `RungCover` | `schema/page.ts`, `schema/work.ts`, `Rail.astro`, `Text.astro`, `WorkCard.astro`, `layouts/CaseStudy.astro`, new `src/components/RungCover.astro`, `lib/markdown.ts`, `scripts/new-work.ts`, `content/i18n/*.json` (replace `studioLink`), current `content/pages/home/*.json` (`studioLink` → `more`), unit test for `pnpm` commands in rail `code` | **site** still green on the current content |
| B3 | Section types `multiply`, `ladder` | `schema/page.ts`, new `Multiply.astro`, `Ladder.astro`, `Sections.astro`, `lib/markdown.ts`, specimen, `code/AGENTS.md`, new `tests/e2e/ladder.spec.ts` (against the specimen in a preview build, or held until C1) | **build**; ladder works with the keyboard and with JS off |
| B4 | The meter | new `motion/probe.js`, `elements/site-meter.js`, `elements/site-meter.css`; `elements/site-scene.js` (marks); `scenes/contract.d.ts`, `docs/engine-contract.md` (`stats`); `scenes/chair-turn/index.js` (`stats`); `Figures.astro`, `SceneBlock.astro`, `Turntable.astro`, `src/components/mdx/SceneEmbed.astro` (`meter`); `schema/page.ts`; `content/i18n/*.json` (meter strings, `copy-en.md` §3); `tests/unit/meter-size.test.ts` | `pnpm check`; meter ≤ 3 KB; **site** green on the current content with one `meter: true` added to the current home's chair as a smoke test |
| B5 | Scene `stepping-stones` and section `path` | `pnpm scene:new stepping-stones --engine=ogl`; `scenes/stepping-stones/{index.js,look.js,scene.json,README.md}`, `scenes/registry.js`, `budgets.json` (cap 25), new `scripts/stones-poster.mjs`, `public/stones/poster.webp`, `schema/page.ts`, new `Path.astro`, `styles/path.css`, `Sections.astro`, `lib/markdown.ts`, specimen, `tests/boundary/standalone.html`, `code/AGENTS.md` | **build**; `pnpm budget` shows the scene under 25 KB; the README records the measured weight; the specimen shows poster, pin, six stops, reduced-motion rest |
| C1 | Content swap, both languages | `content/site.json` (segments, `requiredPages`, `templates`); `content/pages/{home,work,contact}/*`; new `content/pages/{how,benchmarks}/*`; delete `content/pages/studio`; new `content/works/{html,vite,astro,islands,app,fullstack}/*`; delete `forma`, `soma`, `tempo`; `content/shared/{nav,footer,ctas,clients,services,facts}.json`; `content/i18n/*`; `content/media.json` (alt text only if needed); `src/pages/[specimen].astro` (it names `content.works[0]`). Write `hu` first, then `en`; run `pnpm i18n:status` | `pnpm check` and `pnpm build` pass. `test:site` is expected to fail until C2 |
| C2 | Tests, fixtures, Lighthouse URLs | Every file in the “Tests that change” table; new `path.spec.ts`, `meter.spec.ts` | `pnpm build && pnpm test:site` green except screenshots; `pnpm test:fixtures` green |
| C3 | Re-measure and settle the numbers | `pnpm verify`, then `pnpm ci:local` for Lighthouse; update `content/shared/facts.json`, the “What you get” table in `README.md`, scene READMEs. Optional, on the owner's machine: re-run `bench/3d-scroll` on the current chair and regenerate `docs/benchmarks/3d-scroll.{md,html}` and `src/lab/benchmarks/3d-scroll.json`; then remove the 9,176 line from M4 | `pnpm ci:local` green; no fact fails `check-facts`; README numbers equal `facts.json` |
| C4 | Baselines, docs, clean-up | `pnpm shots --update-snapshots` (a person reviews); `code/DESIGN.md` (art direction, copy lengths), `code/ANIMATION.md` (ledger rows), `code/AGENTS.md`, root `AGENTS.md` and `README.md` (the starter is no longer “a bilingual studio site”), `code/docs/studio-studies.md`; remove unused media from `content/media.json` after pointing `scenes/*/scene.json` defaults and fixtures at kept images; optional redirects in `lib/hosting.ts` + `pnpm hosting` | `pnpm verify` green; `git grep -i -E "forma|soma|tempo|atelier"` finds nothing in `code/content`, `code/src` and `code/tests` |
| C5 | Hungarian review and lock | Owner reads every `hu` file; then `pnpm i18n:lock` for each `en` file | `pnpm i18n:status` clean; `pnpm check --release` passes |

Parallel work: A2 and B1 can start together; B3, B4 and B5 are independent of each other once B1 has landed; C1
needs all of B. Give B5 to an agent with the `3d` skill and B3 to one with `scroll-animation`. C1's Hungarian
goes through the `eng-to-hun` skill.

---

## 10. Hungarian

- **Source language stays `hu`** (`content/site.json`). The EN in this document is the approved text; the builder
  writes each `hu` string from it first, then the `en` string with its `sourceHash`.
- **Every EN string in this document and in `copy-en.md` is to be translated.** None is exempt: headings, ledes,
  step texts, tile labels, table series and row labels, meter strings, alt text, SEO descriptions, CTA, footer,
  facts labels.
- **Register (recommended, Q4):** informal second person (tegező) where the reader is addressed, first person
  plural for the starter (“mi”), short declarative sentences. Most sentences address nobody and need no choice.
  The current glossary says formal (magázó); that fitted a studio writing to clients. This site talks to
  developers and studio leads about tools, and Hungarian developer writing is informal. Update
  `content/i18n/glossary.json` `tone.hu` to match the decision.
- **Keep in English:** commit, build, deploy, framework, pull request, diff, bundle, runtime, hydration, shader,
  budget (as the name of the mechanism and the file), and every file path, command and product name. Hungarian
  suffixes attach with a hyphen where pronunciation needs it (build-et, commitot, a deploy után).
- **Glossary additions** (`terms`): ladder → létra; rung → fok; stepping stone → lépőkő; benchmark, measurement →
  mérés; check (noun) → ellenőrzés; budget (running text, as a limit) → keret; section → szekció; scene → jelenet;
  island → sziget; build step → build lépés; source of truth → egyetlen forrás.
- **Typography:** „…” and a spaced en dash in Hungarian. This copy avoids dashes, so few will be needed. Decimal
  comma in typed numbers (5,6 KB); the meter formats live numbers by `lang` on its own.
- **Length:** Hungarian runs about 15 to 25 percent longer. Tight spots: the four nav labels at 320 px, the six
  `path` step titles (≤ 40), marquee items (≤ 40), rail titles. Hero heading is the name and does not change.
- **Slugs** are in section 2 and are part of this design; do not let a translator change them.

---

## 11. Open questions for the owner

| # | Question | Recommended answer |
| --- | --- | --- |
| Q1 | The 3D. Is a new procedural scene (six stepping stones, heights from the measured framework JavaScript) the right “complex 3D” for home, with the chair kept only on the Benchmarks page as the test object? | Yes. The stones carry the idea, need no model file or image, and print their own bill. The chair stays because the benchmark measured it; re-run the benchmark on the current 6,002-triangle chair in task C3 so the page and the numbers agree |
| Q2 | The hero image. Keep `fold`, or replace it with the paper-staircase brief in section 5? | Keep `fold` for the rebuild. Replace it afterwards as a separate change, because image generation costs money and the home LCP has a 0.12 s margin |
| Q3 | Contact details and source links. Which email goes on the contact page, and is the GitHub repository public so ledger rows can link to their source files? | Use your own address. If the repository is public, add `repo` to `content/site.json` and link every `ref`; if not, show paths as plain code |
| Q4 | Hungarian register. Informal (tegező) for this site, although the glossary says formal? | Yes, informal, and update the glossary. The audience is developers and studio leads, not the studio's clients |

### Answers applied for the build (21 Dec 2026, controller defaults, owner may overrule)

- **Q1:** yes. Stones scene on home; the chair moves to Benchmarks as the test object. Re-running the benchmark is left for the owner's machine (C3, optional).
- **Q2:** keep `fold`. The owner asked to keep the hero as it is. The replacement brief is not generated.
- **Q3:** keep the fictional `hello@paperweight.example`. The repository is private (checked with `gh`), so ledger rows show paths as plain code with no links.
- **Q4:** informal Hungarian (tegező); update `glossary.json` `tone.hu`.
