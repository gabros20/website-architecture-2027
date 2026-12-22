# AGENTS.md

A static Astro site where a few parts are React. The page is HTML; each React part (an island) loads its own JavaScript.

## Where things are

| Path | What it is |
| --- | --- |
| `src/pages/` | One file per address. `tools/[id].astro` makes a page for every machine. `hu/` has the Hungarian addresses |
| `src/i18n/` | The words, `en.ts` and `hu.ts`, and the language helpers |
| `src/layouts/Page.astro` | Head, share tags, header, footer |
| `src/features/<name>/` | Everything about one feature: `.astro` parts, `.tsx` islands, logic and its tests |
| `src/features/demo/` | The page that explains the template, at `/`. Not part of your project |
| `src/content.config.ts`, `src/data/` | Content with a schema. A wrong value stops the build |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `tests/e2e/` | Browser tests. `pages.spec.ts` checks every page in `package.json` → `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

## Rules

1. **`.astro` first, island last.** Use React only for state that changes in the browser. A toggle or a menu is a small `<script>` in the `.astro` file.
2. **Pick the latest loading moment that works.** `client:visible` for most, `client:idle` when it is on the first screen, `client:load` only when the visitor needs it at once. Never `client:only` without a reason in a comment: it sends an empty box.
3. **Islands share a module, not context.** See `features/plan/plan-store.ts`. The server snapshot has to equal the first client render.
4. **Pass islands only what they use.** Props are written into the HTML.
5. **Logic in plain `.ts` files** beside the feature, with a unit test. Write the test first and see it fail. Behaviour gets a browser test.
6. A feature never imports from another feature's insides, except its store or its logic file.
7. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
8. Never edit generated files: `tokens.css`, `vercel.json`, `wrangler.jsonc`, `public/_headers`, `deploy/Caddyfile`.

**Security policy.** Each page carries the hashes of its own inline scripts, written by Astro. The header allows inline scripts, and the browser applies the stricter of the two. Do not remove `security.csp` from `astro.config.ts`.

## Two languages

English is at `/`, Hungarian under `/hu/` (Astro's `i18n` routing). A page is written once and reads its words for `Astro.currentLocale`; the file in `pages/hu/` only renders it. An island gets the words it needs as a prop, never a whole words file, and imports only `i18n/format.ts`.

- Words: `src/i18n/`. Machine names and notes: `src/data/tools.json` (English, shared with other templates) and `tools.hu.json`. The explaining page: `src/features/demo/words.ts`. A missing word fails `check` or the build.
- A new page needs its file in `pages/hu/`, a line in `config.pages` for each language, and its path in `sitemap.xml.ts`.
- Add a language: its words file, an entry in `i18n/index.ts` and in `astro.config.ts` → `i18n.locales`, a `pages/<code>/` folder, `tools.<code>.json` with its line in `content.config.ts`, and `words.ts` of the demo.
- Remove one: undo the same list. Then update `tests/e2e/languages.spec.ts`.
- `404.html` is one file for every wrong address, so it shows all languages.

## Sample data and live data

| What | Sample | Live |
| --- | --- | --- |
| The machines | `src/data/tools.json`, `tools.hu.json` | Change the loader in `src/content.config.ts`, keep the schema |
| The reservation form | `PUBLIC_SAMPLE_DATA=true` for the build: it sends nothing and says so | `PUBLIC_RESERVATIONS_URL`. Another origin also goes into `config.hosting.csp` as `connect-src` |

## Start without the explaining page

`bun run new astro-react-islands <folder> --blank` in the collection leaves it out. By hand: delete `src/features/demo/`, `src/styles/explain.css`, `src/styles/demo.css` and `tests/e2e/demo.spec.ts`, remove both imports from `src/styles/index.css`, and write your own `src/pages/index.astro`. `pages/hu/index.astro` shows it in Hungarian.

## Commands

| | |
| --- | --- |
| `bun run dev` | Local site |
| `bun run check` | After every edit: types, lint, format, unit tests, generated files |
| `bun run ci` | Before a push: check, build, weight limits, browser tests |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run format` | Fixes formatting |
| `bun run share` | Redraws the share image |
| `bun run generate` | After changing `DESIGN.md` or `config.hosting` |

**Skills:** `brand`, `ship`, `climb`, `astro` in `.agents/skills/`.
**Outgrown?** When most of a page is islands, or people sign in, use `climb`: `4-react-spa` for a private app on an existing API, `5-tanstack-start-fullstack` when you own the data.
**Too much?** No island left after a cleanup means `2-astro-vanilla` fits, and saves the visitor React.
