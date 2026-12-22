# 0011: The starter's own site proves its claims

**Status.** Accepted (21 December 2026).

**Decision.** The site in `templates/2-astro-vanilla/` stops being a fictional studio and becomes the starter's own demo, code and test.
Every claim it makes is either a number from a file in this repository, with the file named, or a number measured
in the visitor's browser while they read. The design is `docs/dogfood/IA.md`; the long copy is
`docs/dogfood/copy-en.md`. Four pieces carry the idea.

1. **One facts file.** `content/shared/facts.json` holds every number the site prints (`value`, `unit`, `asOf`, a
   repository `source`, a label per language, an optional machine `check`). Sections name a fact by id and never
   type a number (principle 3 of the spec: one place per fact). `scripts/check-facts.ts` runs in `pnpm check`
   (sources and ledger `ref` paths exist, every named fact exists) and, with `--built`, in `pnpm test:site`:
   every fact with a `check` (`budget:…`, `bench:…`, `count:…`) must equal what the build measures, within 0.05 KB
   for budgets and exactly otherwise. A stale number fails the build, and the `stale-fact` fixture proves it.
2. **A page meter.** A small element, `<site-meter>`, shows the visitor what the page has cost so far (HTML,
   JavaScript before and after the first interaction, CSS, requests, first contentful paint) and what a scene
   cost when it loaded. It reads the browser's own Resource Timing, paint and User Timing entries, sends nothing
   anywhere, stores nothing and starts no loop. Its code, with the probe helper, is capped at 3.5 KB brotli by a unit
   test (3 KB until 21 December 2026, when sizes from the cache and from the build's list made a repeat visit read
   true instead of 0), and it loads only on pages that print a live figure. On 22 December 2026 the page bill's six
   tiles became `weigh` bar charts that set this page next to the median website, a Next.js page and Google's
   threshold, with download times on a slow phone connection: tiles of bytes answered no question a visitor asks.
3. **A new scene, `stepping-stones`.** The complexity ladder as six procedural stones on the existing OGL adapter:
   about 9,000 triangles, no model file, no texture, zero asset bytes. Scroll walks the camera along them through
   the same `site-pin` fraction the chair uses. It is the only new engine code on the site. Its cap in
   `budgets.json` is **25 KB** activated, the same as the chair; the estimate is 16 to 18 KB (OGL parts 11.7 KB per
   0009, plus about 5 KB of scene code) and the measured figure is recorded in its README. It adds no engine and no
   client dependency, so only the cap needs this record.
4. **Six new section types.** `ledger`, `figures` and `compare` (static HTML and scoped CSS, no script of their own),
   then `multiply`, `ladder` and `path`, each added by the recipe in `templates/2-astro-vanilla/AGENTS.md`. They are written for this
   site but are general: a ruled list, tiles of numbers, bars with a table, a grid that multiplies, a form-driven
   ladder, a pinned path.

**Why.** A starter that tells people it ships plain HTML and checks its own rules should show the evidence on its
own pages and fail its own build when the evidence goes stale. A fictional studio could not do that, and its
numbers lived in prose that nothing checked.

**Answers to the open questions (21 December 2026, controller defaults; the owner may overrule).**

- **Q1, the 3D.** Yes: the stepping-stones scene is the complex 3D on the home page. The chair moves to the
  Benchmarks page as the test object. Re-running the benchmark on the current chair is left for the owner's
  machine (task C3, optional).
- **Q2, the hero image.** Keep `fold`. The replacement brief is not generated; image generation costs money and the
  home LCP margin is small.
- **Q3, contact and source links.** Keep the fictional `hello@paperweight.example`. The repository is private, so
  ledger rows show paths as plain code and link nothing.
- **Q4, Hungarian register.** Informal (tegező). `content/i18n/glossary.json` `tone.hu` is updated to match in task C1.

**Consequences.**

- Re-measuring (a new section, a library bump, a rebuilt scene) means updating `facts.json` values and `asOf`
  dates; the check tells you which. Facts without a `check` (Lighthouse medians, the three-ways test page, library
  sizes) are dated lab records with a source, and the site prints both.
- Budgets are never facts: figures read them from `budgets.json` through a `BudgetRef`, so a budget cannot be
  typed into content. Raising one still needs a decision record.
- The site adds a scene to the registry and a cap to `budgets.json`; the isolation test and the budget check apply
  to it as to every scene. Nothing loads before first paint.
- The old studio content and its fixtures are replaced in task C1 and C2; until then the current content builds
  unchanged next to the new parts.

**Not decided here.** Real-user monitoring (the meter shows one visitor their own numbers and stores nothing), a
replacement hero image, and the three-ways test pages as a machine-checked `bench/` folder.
