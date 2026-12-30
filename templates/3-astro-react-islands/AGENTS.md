# AGENTS.md

A static Astro site where a few parts are React. The page is HTML; each React part (an island) loads its own JavaScript.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `src/pages/` | One file per address. `blog/[id].astro` with `getStaticPaths` makes a page for every entry of a collection. |
| `src/pages/hu/` | The Hungarian addresses, one line per page | <!-- hungarian -->
| `src/words/` | Every word a visitor can read, one file per language, and the language helpers. `product.*.ts` has the name of your product: change it first |
| `src/layouts/Page.astro` | Head, share tags, header, footer |
| `src/features/<name>/` | Everything about one feature: `.astro` parts, `.tsx` islands, logic and its tests |
| `src/features/demo/` | The page that explains the template, at `/` | <!-- example -->
| `src/content.config.ts`, `src/data/` | Content with a schema. A wrong value stops the build |
| `scripts/address.ts` | The public address: `SITE_URL`, or the one Vercel gives |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `tests/e2e/` | Browser tests. `pages.spec.ts` checks every page in `package.json` → `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

The print studio is the example: `features/{catalogue,plan,reservation}`, their pages, `src/data`, the photos, `content.config.ts`, `words/studio.*.ts`, `studio.css` and `studio.spec.ts`. Lines in other files that belong to it end with `example`. A project made with `--blank` has none of it. <!-- example -->

## Rules

1. **`.astro` first, island last.** Use React only for state that changes in the browser. A toggle or a menu is a small `<script>` in the `.astro` file.
2. **Pick the latest loading moment that works.** `client:visible` for most, `client:idle` when it is on the first screen or is a form that nobody may lose, `client:load` only when the visitor needs it at once. Never `client:only` without a reason in a comment: it sends an empty box.
3. **Islands share a module, not context.** Keep the state in a plain `.ts` file and read it with `useSyncExternalStore`. The server snapshot has to equal the first client render.
   `features/plan/plan-store.ts` does it, with other tabs and a reload. <!-- example -->
4. **Pass islands only what they use.** Props are written into the HTML.
5. **Logic in plain `.ts` files** beside the feature, with a unit test. Write the test first and see it fail. Behaviour gets a browser test.
6. A feature never imports from another feature's insides, except its store or its logic file.
7. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
8. Never edit generated files: `tokens.css`, `vercel.json`, `wrangler.jsonc`, `public/_headers`, `deploy/Caddyfile`.

**Security policy.** Each page carries the hashes of its own inline scripts, written by Astro. The header allows inline scripts, and the browser applies the stricter of the two. Do not remove `security.csp` from `astro.config.ts`.

## Languages

English is at `/`, every other language under its code (Astro's `i18n` routing). A page is written once and reads its words for `Astro.currentLocale`; the file in `pages/<code>/` only renders it. An island gets the words it needs as a prop, never a whole words file, and imports only `words/format.ts`.

- Words: `src/words/`. A word that is missing in one language fails `check`.
- Content: one entry per thing, with the other languages under their code. `tools.json` and `tools.hu.json` show it. <!-- example -->
- The page that explains the template: `src/features/demo/words.ts`. <!-- example -->
- A new page needs its file in the folder of each other language, and a line in `config.pages` for each. Pages from a collection also need a line in `sitemap.xml.ts`.
- Add a language: its words files, an entry in `words/index.ts` and in `locales` of `astro.config.ts`, a `pages/<code>/` folder, and its text in every collection.
- Remove Hungarian: delete `src/pages/hu/`, the `hu.ts` files, every line that ends with `hungarian`, its addresses in `config.pages`, and `tests/e2e/languages.spec.ts`. A new project made with `--english` starts without it. <!-- hungarian -->
- `404.html` is one file for every wrong address, so it shows all languages.

<!-- example:start -->
## Sample data and live data

| What | Sample | Live |
| --- | --- | --- |
| The machines | `src/data/tools.json`, `tools.hu.json` | Change the loader in `src/content.config.ts`, keep the schema |
| The reservation form | `PUBLIC_SAMPLE_DATA=true` for the build: it sends nothing and says so | `PUBLIC_RESERVATIONS_URL`. Another origin also goes into `config.hosting.csp` as `connect-src` |

<!-- example:end -->
## Add something

| What | Steps |
| --- | --- |
| A page | `src/pages/about.astro` with the `Page` layout, one line in the folder of each other language, the addresses in `config.pages`. The sitemap finds it |
| A header link | A line in `links` of `src/layouts/Page.astro` |
| A blog, or anything repeated | A collection in `src/content.config.ts`, a `[id].astro` page, a line in `sitemap.xml.ts`. Search the Astro docs for "content collections" |
| An island | `src/features/<name>/Thing.tsx`, its words as a prop, `<Thing client:visible />` in the page. A button that needs React stays off until `useReady()` is true, or an early click is lost |

## Something from another site

The security policy allows only your own address. List the other one in `package.json` → `config.hosting.csp`, then `bun run generate`:

| What | Entries |
| --- | --- |
| A form service, an API | `connect-src`, and `form-action` when the form also works without JavaScript |
| Analytics, a tag manager, a chat bubble | `script-src` and `connect-src`, often `img-src` and `frame-src` too |
| A video, a map, a booking calendar | `frame-src` |

`"connect-src": "https://api.example.com"` is enough, your own address is always allowed. Keep `'unsafe-inline'` in `script-src`, see the security policy above. Whatever is still blocked shows in the console of the browser. Test it with `bun run build && bun run preview`, the dev server has no policy.

## Commands

| | |
| --- | --- |
| `bun run dev` | Local site |
| `bun run check` | After every edit: types, lint, format, unit tests, generated files |
| `bun run ci` | Check, build, weight limits, browser tests. Runs by itself when you push `main` (`.githooks/pre-push`), and nowhere else: GitHub tests nothing |
| `BROWSERS=all bun run e2e` | Safari and Firefox too, before a release |
| `bun run format` | Fixes formatting |
| `bun run share` | Redraws the share image |
| `bun run generate` | After changing `DESIGN.md` or `config.hosting` |

**Skills:** `brand`, `ship`, `climb`, `astro` in `.agents/skills/`.
**Outgrown?** When most of a page is islands, or people sign in, use `climb`: `4-react-spa` for a private app on an existing API, `5-tanstack-start-fullstack` when you own the data.
**Too much?** No island left after a cleanup means `2-astro-vanilla` fits, and saves the visitor React.
