# AGENTS.md

A bilingual (Hungarian first, English second) static studio site. Astro is a replaceable build step; the
behaviour lives in a framework-free kit. Read `docs/ARCHITECTURE.md` for the why, `DESIGN.md` for how things
should look and move. Node 24, pnpm 10.

## Where things live

| Folder | What | May import |
| --- | --- | --- |
| `content/` | Everything editors touch: `site.json`, `works/<id>/{meta.json,hu.mdx,en.mdx}`, `pages/<key>/<locale>.json`, `shared/`, `i18n/`, `media.json` | – |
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
| `pnpm check` | Tokens, content lint, content checks, ESLint, stylelint, guard, `astro check`, unit tests |
| `pnpm build` | Tokens, then `astro build` into `dist/` |
| `pnpm test:site` | Tests the existing `dist/`: HTML validation, output scan, budgets, fonts, Playwright, screenshots |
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
| `pnpm shots` | Screenshot comparison (`--update-snapshots` after an intended change, reviewed by a person) |

Generated, never edited by hand: `styles/tokens.css`, `styles/themes.css`, `styles/focus.css`, `styles/fluid/`,
`motion/tokens.js` (from `tokens/` and `fluid.config.json`: `pnpm tokens`), and `public/_headers`,
`public/_redirects`, `vercel.json`, `netlify.toml`, `wrangler.jsonc`, `deploy/` (from `lib/hosting.ts`:
`pnpm hosting`).

## Recipes

**Add a case study.** `pnpm work:new aurora`; push media with `pnpm media:push`; fill `meta.json` (client, services,
cover from `shared/` and `media.json`) and both language files; set `"status": "published"`; `pnpm check`.
Opt out of a language with `"locales": ["hu"]` in `meta.json`.

**Change copy.** Edit the source-language file (`hu`). The English twin becomes *stale*: update it, get it
approved, run `pnpm i18n:lock content/.../en.json`. Stale translations warn on `dev` and fail releases.

**Add a navigation link.** One entry in `content/shared/nav.json` with a route key (`page:<key>` or `work:<id>`)
and a label per language. The route map resolves the URL in each language; an unknown key fails the build.

**Photographs.** Use a `photograph` section with a manifest `media` id, optionally `pinned: true` for the home studio print.

**Motion sections.** Each uses one technique, so a long page can test them together:
`marquee` (`items`, `reverse`: `site-marquee` loops on its own; a view-timeline animation added on top speeds it
up while the page scrolls past; a pause button stops both, WCAG 2.2.2), `statement` (`text`:
lines darken on a view timeline per word), `scene` (`scene`, `load`, `media`, `caption`: a shader in its own
section; one plays at a time), `turntable` (`heading`, `caption`, `alt`: Ív turns once over a sticky stage), `rail` (`heading`, `steps[]` of `media`/`title`/`text`: a sticky stage whose steps
travel sideways on a view timeline) and `gallery` (`media[]`: columns drift on a named view timeline). All rest
under reduced motion. Animate many small boxes, never one very wide one: Safari leaves wide moving layers partly
unpainted.

**Add a section type.** Schema in `schema/page.ts`, component in `src/components/sections/`, a case in
`src/components/Sections.astro`, an entry in the specimen page, and a line here.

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
- Quote YAML frontmatter values that contain `: ` (`title: "Forma: identity"`).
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
- A new engine, a client dependency over 10 KB brotli, any client framework, a budget increase or a hosting
  change needs a decision record in `docs/decisions/`.

## Before you open a pull request

`pnpm verify` passes; fill in `.github/pull_request_template.md`, including budget changes and the human checks.
Pushing to `main` runs `pnpm ci:local` first (the hook is set by `pnpm install`); never skip it with `--no-verify`.
