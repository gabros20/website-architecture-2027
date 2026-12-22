# AGENTS.md

A small site written in HTML, built by Vite, with TypeScript only where something moves. Visitors get static pages.

## Where things are

| Path | What it is |
| --- | --- |
| `index.html`, `booklet/`, `how-to-fold/`, `404.html` | The pages. A folder with an `index.html` is a new address |
| `src/partials/` | Shared parts: `<!-- include header -->` |
| `src/elements/site-*.ts` | Custom elements, named after their file. A new file is enough: each loads only on pages that contain its tag |
| `src/lib/` | Plain functions with their tests beside them. No DOM |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `scripts/pages.ts` | Partials, quoted code (`<!-- code file \| first line -->`), share tags, sitemap and robots |
| `tests/e2e/` | Browser tests. `pages.spec.ts` checks every page in `package.json` → `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

## Rules

1. **HTML first.** A page makes sense with JavaScript off. An element adds behaviour to markup that is already there. Hide controls that need it with `data-needs-js hidden`.
2. **Logic in `src/lib/`, DOM in `src/elements/`.** Logic gets a unit test, behaviour gets a browser test. Write the test first and see it fail.
3. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
4. No inline `<script>` and no `onclick`: the security policy blocks both.
5. A heavy library (Three.js, a chart) loads with `import()` inside its element, when it scrolls into view.
6. Never edit generated files: `tokens.css`, `vercel.json`, `wrangler.jsonc`, `public/_headers`, `deploy/Caddyfile`.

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

## Start without the explaining page

`index.html` explains the template. `bun run new vite-vanilla <folder> --blank` in the collection leaves it out. By hand: delete `src/elements/site-figures.ts`, `src/styles/explain.css` and `tests/e2e/demo.spec.ts`, remove the import from `src/styles/index.css`, and write your own `index.html`.

## A new page

1. Create `name/index.html` from an existing page. Give it its own title and description: the build stops without them.
2. Add the address to `config.pages` in `package.json`, and a link in `src/partials/header.html` if it belongs there.
3. `bun run ci`.

**Skills:** `brand`, `ship`, `climb` in `.agents/skills/`.
**Outgrown?** Copying the same page a fifth time, a second language, or content other people edit: use `climb` to go to `2-astro-vanilla`.
