# AGENTS.md

A bilingual (Hungarian first, English second) static site. A project started with `--blank` has three short pages and
one example work. Without it, the content is the demo: a site about the starter itself, the ladder from one HTML
file to a full-stack framework, its checks and its measurements, each number printed from `content/shared/facts.json`
or measured in the reader's browser (decision 0011). Astro is a replaceable build step; the
behaviour lives in a framework-free kit. Read `docs/ARCHITECTURE.md` for the why, `DESIGN.md` for how things
should look and move. Node 24, pnpm 10.

Skills in `.agents/skills/`: `brand` (start here when you make this into another site), `ship`, `climb`, `astro`
(what changed in Astro since version 5).

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things live

| Folder | What | May import |
| --- | --- | --- |
| `content/` | Everything editors touch: `site.json`, `works/<id>/{meta.json,hu.mdx,en.mdx}`, `pages/<key>/<locale>.json`, `shared/` (including `facts.json`), `i18n/`, `media.json` | – |
| `schema/` | Zod schemas for every content file | `zod` |
| `lib/` | Plain TypeScript: content loader, route map, refs, i18n status, checks, typography | `schema/`, Node |
| `tokens/` | DTCG design tokens → `styles/tokens.css`, `styles/themes.css`, `motion/tokens.js`; the same script writes the focal-point grid `styles/focus.css` (`pnpm tokens`) | – |
| `styles/` | Layered CSS: reset, tokens, base, layout, components, utilities, overrides | – |
| `elements/` | Light-DOM custom elements `site-*` (JS + JSDoc, no build needed) | `motion/`, `gsap` |
| `motion/` | The one ticker, reduced-motion switch, Lenis (off by default) | `gsap`, `lenis` |
| `scenes/` | Scenes by intent; each `scenes/<id>/` has `index.js`, `scene.json`, README | `engines/` |
| `engines/` | Engine adapters (`ogl` today) | the vendor package |
| `src/` | The Astro layer: pages, layouts, components, `content.config.ts` | anything above |
| `scripts/` | CLI used by people, agents and CI | `lib/` |
| `tests/` | `unit/` (lib), `e2e/` (Playwright on `dist/`), `boundary/` (kit without Astro), `shots/`, `fixtures/` | – |

ESLint enforces the import column. Scenes and engines load only through the dynamic `import()` in
`scenes/registry.js`; never import them statically (the asset-isolation test and the budget will fail).

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | Local server, including `/_specimen` |
| `pnpm check` | Tokens, content lint, content checks, facts, ESLint, stylelint, guard, `astro check`, unit tests |
| `pnpm build` | Tokens, then `astro build` into `dist/` |
| `pnpm test:site` | Tests the existing `dist/`: HTML validation, output scan, budgets, facts against the build, fonts, Playwright, screenshots |
| `pnpm verify` | `check --release` → one build → `test:site` → fixture suite. The release gate. |
| `pnpm ci:local` | `verify`, then Firefox and WebKit, Lighthouse CI and a manifest of the tested `dist/`. The `pre-push` hook runs it before `main` (decision record 0010) |
| `pnpm hosting` | Writes every host config from `lib/hosting.ts` (`--check` runs in `pnpm check`) |
| `pnpm smoke <origin>` | Checks a running site (local, preview, production, any host) against the hosting policy |
| `pnpm test:fixtures [name]` | Proves each check fails on broken input (`tests/fixtures/cases.ts`) |
| `pnpm budget` | Per-template weight report against `budgets.json` (after a build) |
| `pnpm i18n:status` / `pnpm i18n:lock <file>` | Translation state; lock after a native speaker approved a translation |
| `pnpm media:push <file> --id <id> --alt-hu "…" --alt-en "…"` | Stores an original under an immutable key and adds it to `content/media.json` |
| `pnpm work:new <id>` | New case study (draft) in both languages |
| `pnpm scene:new <id> --engine=ogl` | New scene folder, registered |
| `pnpm fonts:hu` | Recuts the 2 KB Hungarian font files from Fontsource's latin-ext after a font upgrade (needs fonttools; decision 0012) |
| `pnpm shots` | Screenshot comparison (`--update-snapshots` after an intended change, reviewed by a person) |

Generated, never edited by hand: `styles/tokens.css`, `styles/themes.css`, `styles/focus.css`, `styles/fluid/`,
`motion/tokens.js` (from `tokens/` and `fluid.config.json`: `pnpm tokens`), and `public/_headers`,
`public/_redirects`, `vercel.json`, `netlify.toml`, `wrangler.jsonc`, `deploy/` (from `lib/hosting.ts`:
`pnpm hosting`).

## Recipes

**Add a case study.** `pnpm work:new aurora`; push media with `pnpm media:push`; fill `meta.json` (client, services,
cover from `shared/` and `media.json`) and both language files; set `"status": "published"`; `pnpm check`.
Opt out of a language with `"locales": ["hu"]` in `meta.json`.

**Change copy.** Words live in `content/`, one file per language (`pages/<key>/<locale>.json`, `works/<id>/<locale>.mdx`,
`i18n/<locale>.json` for buttons and labels) or one `{ "hu": …, "en": … }` pair (`shared/`, `media.json`, work
`meta.json`). Edit the source-language file (`hu`). The English twin becomes *stale*: write it anew from the same
facts (not sentence by sentence), get it approved, run `pnpm i18n:lock content/.../en.json`. Stale translations warn
on `dev` and fail releases. Tone: `content/i18n/glossary.json`.

**Add or remove a language.** `locales`, `localeNames` and `segments` in `content/site.json`, then one file per
language (or one key per pair) everywhere above; `pnpm check` names what is missing. Both languages are under a
prefix (`/hu/`, `/en/`). `tests/e2e/languages.spec.ts` checks the switch and that no English shows up in Hungarian.

**Add a navigation link.** One entry in `content/shared/nav.json` with a route key (`page:<key>` or `work:<id>`)
and a label per language. The route map resolves the URL in each language; an unknown key fails the build.
The footer (`footer.json`) also takes links to other sites: `url` with `https://` in place of `route`, one address or one per language.

**Photographs.** Use a `photograph` section with a manifest `media` id, optionally `pinned: true` for a print that opens over a short sticky passage.

**Motion sections.** Each uses one technique, so a long page can test them together:
`marquee` (`items`, `reverse`: `site-marquee` loops on its own; a view-timeline animation added on top speeds it
up while the page scrolls past; a pause button stops both, WCAG 2.2.2), `statement` (`text`:
lines darken on a view timeline per word), `scene` (`scene`, `load`, `media`, `caption`: a shader in its own
section; one plays at a time), `turntable` (`heading`, `caption`, `alt`: Ív turns once over a sticky stage), `rail` (`heading`, `steps[]` of `media`/`title`/`text`: a sticky stage whose steps
travel sideways on a view timeline) and `gallery` (`media[]`: columns drift on a named view timeline). All rest
under reduced motion. Animate many small boxes, never one very wide one: Safari leaves wide moving layers partly
unpainted.

**Static sections that carry numbers and lists.** Each is plain HTML and scoped CSS with no script of its own.
`figures` (`heading`, `intro`, `note`, `items[]` of `label` + `fact` + optional `budget`: tiles with the
number, its source and date, and a bar against a budget read from `budgets.json`), `compare` (`series[]`, `rows[]` of `label` + `facts[]`, one fact per
series: bars on one scale per row, plus a table for assistive technology; `more` links to a route) and `ledger`
(`rows[]` of `term`, `text`, optional `proof`, `ref` (a repository path, set as code), `to` and `anchor`: a ruled
list).

**This page next to other pages.** `weigh` (`heading`, `intro`, `note`, `speed` (a fact in Mbit/s), `timeLabel`,
`here`, `charts[1..3]` of `title`, `live` (`js`, `total` or `fcp`), optional `facts` (build fallback for this page's
row; for `js`, before and after first input), `legend` and `others[]` of `label` + `fact`): one bar chart per
measure, this page's row first and references (the median website, a framework page, Google's threshold) below it
on one scale, with download times at `speed` for kilobyte charts. The page meter fills this page's row with the
reader's own measurement and rescales the chart; without JavaScript the row shows the build facts, labelled, and a
chart without them is hidden. Write the copy for a visitor who asks: what is this number, is it small, compared to
what, and why. Outside references are facts whose source is the spec's "Outside references" table.

**Pictures that need no script.** `multiply` (`heading`, `works`, `breaks`, `pages`, `languages`, `byHand`, `shared`, optional `fact` that must equal `pages × languages`: a grid of that many page glyphs; a named view timeline lands a mark on each header line, row and column set by `:nth-child`; the end state without `animation-timeline`, with reduced motion or without JS) and `ladder` (`questions[]` of `text` + `work`, `otherwise`, `rungs[]` in rung order, `notReasons`, `yes`, `no`, `reset`: radio pairs and `:has()` fill the step of the first Yes; a disabled submit button stops Enter from reloading; `<button type="reset">` clears it; work ids must be in `rungs`).

**The 3D ladder.** `path` (`heading`, `intro`, `scene`, `steps[3..8]` of `title`, `text`, `figure`, `value` (KB of
framework JavaScript), optional `work`, `open` (hatched: "at least") and `here` (ringed: this site, at most one);
`caption`, `alt`, `more`, `meter`): a pinned stage over a 400lvh runway. The `stepping-stones` scene builds its stones
from the section's `data-values` and walks the camera stone to stone; each step's highlight is CSS from the pin's
`--p`, with index and count from `:nth-child` and `:has()` (the CSP forbids inline styles). Without motion, JS or
WebGL 2: the poster and the steps in flow. Recapture the poster after changing the scene:
`scenes/stepping-stones/README.md`.

**The meter.** `meter: true` on `scene`, `turntable` or `path` (and `<Scene meter>` in MDX) prints the scene's bill
under it: when it loaded, its code over the network, its first frame, frames drawn and the longest frame, measured
in the reader's browser from `site-scene`'s User Timing marks, beside its build figure and cap. A `weigh` chart's own row is filled the same way. `motion/probe.js` collects, `elements/site-meter.js` prints; together they stay under
3.5 KB brotli (`tests/unit/meter-size.test.ts`). A file counts at its compressed size whether it came over the network
or from the cache, so a repeat visit never reads 0; where Safari hides a cached file's size, the meter takes it from
`dist/meter-sizes.json` (written by `scripts/meter-sizes.ts` after the build). Two labels only: "your browser, now"
and the build figure. A value that can't be measured says why in words. Screenshots mask `[data-live]` and a
`weigh` chart's own row. On CSS-only sections
(`statement`, `multiply`, `ladder`) `meter: true` prints the fixed line "JavaScript for this effect: 0 bytes".

**The lab and the frame graph.** `lab` (`media`, `effects[]` with `scene`, `title`, `text` and a weight `fact`) shows one photograph
through several scenes, with controls (`elements/site-lab.js`). Only the first scene loads by itself. The controls use
`site-scene`'s `tune({ detail, repeat })`, its `scene` attribute (another scene mounts in place) and `data-max-dpr`.
`frames: true` on `rail` or `turntable` adds the live frame graph (`elements/site-frames.js`), which counts only while
the reader scrolls that section. `tests/e2e/frames.spec.ts` holds the Effects page to a limit: milliseconds of
main-thread work per frame on a slowed processor (`frames` in `budgets.json`).

**Numbers are facts.** A section never types a number: it names an id from `content/shared/facts.json` (`value`,
`unit`, `asOf`, a repository `source`, labels in every language, optional `check`). `pnpm check` verifies sources,
ledger `ref` paths and fact ids; `pnpm test:site` compares every fact that has a `check` with the build
(`budget:…` from `.astro/budget-report.json`, `bench:…`, `count:…`) and fails a stale number. Re-measure, then
update the `value` and `asOf` (decision record 0011).

**Add a section type.** Schema in `schema/page.ts`, component in `src/components/sections/`, a case in
`src/components/Sections.astro`, a case in `lib/markdown.ts` (the Markdown twin), an entry in the specimen page,
and a line here.

**Add a scene.** `pnpm scene:new <id> --engine=ogl`, implement the contract (`docs/engine-contract.md`), record
the activated weight from `pnpm budget` in its README and a cap in `budgets.json`.

**Change a hosting rule** (a header, a redirect, caching). Edit `lib/hosting.ts`, run `pnpm hosting`, check the
diff of every generated file, and run `pnpm smoke` against `pnpm preview` and, after the deploy, the live origin.

**Deploy.** Vercel (the demo): push to `main`; the build writes `.vercel/output` with the routing. Cloudflare:
`cf deploy`. Netlify: `netlify deploy --dir=dist --prod`. VPS: rsync `dist/` to `/srv/site/dist` with
`deploy/nginx.conf` or `deploy/Caddyfile`. Then `pnpm smoke <origin>`. Set `origin` in `content/site.json` to the
real domain first: a placeholder fails release mode.

## Content rules the checks enforce

- Case-study MDX may use only: `<Gallery ids={["…"]} />`, `<MediaPair left="…" right="…" />`, `<Video id="…" />`,
  `<Quote by="…">…</Quote>`, `<Scene id="…" load="visible|interaction" />`. No imports, exports, expressions,
  scripts, event handlers, or raw HTML in `.md`.
- Typography is typed: Hungarian „…” and a spaced en dash (–); English “…” and an em dash (—). No straight
  double quotes or `--` in prose.
- Quote YAML frontmatter values that contain `: ` (`title: "Vanilla + Astro: rung 2"`).
- Every image needs `alt.hu` and `alt.en` in `media.json` (`""` only for decorative images).
- Section order and ids match across a page's language files (set `"parity": false` with a reason to opt out).

## Code rules

- No client UI framework, no `client:*` directives (guard; a decision record can approve a page).
- Light DOM only; no `attachShadow`. Elements work without JavaScript first, then enhance.
- CSS values come from tokens: no hex, rgb or raw `px`, no raw `font-size` or `z-index`; `!important` only in
  `styles/overrides.css`.
- Write a usable base first, then guard the whole enhancement with a matching `@supports` or size `@container`.
  An earlier declaration cannot rescue an unsupported unit mixed with `var()`. See Appendix A of the spec.
- Respect reduced motion everywhere, including a change while the page is open.
- Nothing that can be the page's largest paint starts at exactly opacity 0: split words start at 0.01 (invisible,
  but painted for LCP) and a first-screen picture at 1. Dim text with `--color-text-muted`, never with `opacity`.
- Start nothing optional before the largest paint: scenes wait for their poster (`site-scene` does this), and an
  element shared by several sections is imported once, from a script-only component in `src/components/scripts/`.
- Fonts are declared `latin` first, then `latin-ext`, then the Hungarian file; run `pnpm fonts:hu` after a
  Fontsource upgrade. Preloads come from `fontData`, not from `<Font preload>`.
- Anything content can lengthen (navigation, tags, labels) wraps with a gap; logos in `fr` columns get a
  `min-inline-size`; small links are at least 24 × 24 px. Check 320 px with the longest real navigation.
- A fixture edits structure (a component tag, a frontmatter key, a copied entry), never a sentence of sample copy.
- After any code change, rebuild and run `node scripts/check-facts.ts --built`: the site prints its own numbers.
- A new engine, a client dependency over 10 KB brotli, any client framework, a budget increase or a hosting
  change needs a decision record in `docs/decisions/`.

## Before you open a pull request

`pnpm verify` passes; fill in `.github/pull_request_template.md`, including budget changes and the human checks.
Pushing to `main` runs `pnpm ci:local` first (the hook is set by `pnpm install`); never skip it with `--no-verify`.
