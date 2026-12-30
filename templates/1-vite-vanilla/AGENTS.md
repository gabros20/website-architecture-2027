# AGENTS.md

A small site written in HTML, built by Vite, with TypeScript only where something moves. Visitors get static pages.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Where things are

| Path | What it is |
| --- | --- |
| `index.html`, `404.html` | The pages. A folder with an `index.html` is a new address: `about/index.html` is `/about` |
| `src/words/` | Every word a visitor can read, one file per language. `product.*.ts` has the name of your product: change it first. `home.*.ts` is the start page |
| `hu/` | One line per page: `<!-- page about/index.html -->`, the same page with Hungarian words | <!-- hungarian -->
| `src/partials/` | Shared parts: `<!-- include header -->` |
| `src/elements/site-*.ts` | Custom elements, named after their file. A new file is enough: each loads only on pages that contain its tag |
| `src/lib/` | Plain functions with their tests beside them. No DOM |
| `src/styles/` | `tokens.css` (generated), `kit.css` (shared classes), `site.css` (this site only) |
| `scripts/address.ts` | The public address: `SITE_URL`, or the one Vercel gives |
| `scripts/pages.ts` | Words, partials, quoted code (`<!-- code file \| first line -->`), hreflang and share tags, sitemap and robots. `highlight.ts` colours the quoted code |
| `tests/e2e/` | Browser tests. `pages.spec.ts` checks every page in `package.json` → `config.pages` |
| `DESIGN.md` | Every design value. See the `brand` skill |

The booklet planner is the example: its two pages, `site-booklet.ts`, `lib/booklet.ts`, `words/studio.*.ts`, `studio.css` and `studio.spec.ts`. The start page explains the template. A project made with `--blank` has neither. <!-- example -->

## Rules

1. **HTML first.** A page makes sense with JavaScript off. An element adds behaviour to markup that is already there. Hide controls that need it with `data-needs-js hidden`.
2. **Logic in `src/lib/`, DOM in `src/elements/`.** Logic gets a unit test, behaviour gets a browser test. Write the test first and see it fail.
3. Use the classes in `kit.css` and the tokens. A raw colour or pixel size belongs in `DESIGN.md`.
4. No inline `<script>` and no `onclick`: the security policy blocks both.
5. A heavy library (Three.js, a chart) loads with `import()` inside its element, when it scrolls into view.
6. No words in the HTML or in an element. A page says `{{about.title}}`; an element reads a `data-` attribute that the page filled. Put each word in every language.
7. Never edit generated files: `tokens.css`, `vercel.json`, `wrangler.jsonc`, `public/_headers`, `deploy/Caddyfile`.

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

## A new page

1. Create `name/index.html` from an existing page, with its words in `src/words/`, in `en.ts` or a file of its own like `home.en.ts`. Title and description are required: the build stops without them.
   In Hungarian: the same words, and `hu/name/index.html` with one line, `<!-- page name/index.html -->`. <!-- hungarian -->
2. Add its address, in every language, to `config.pages` in `package.json`, and a link `{{at}}/name` in `src/partials/header.html` if it belongs there.
3. `bun run ci`.

## Something from another site

The security policy allows only your own address. List the other one in `package.json` → `config.hosting.csp`, then `bun run generate`:

| What | Entries |
| --- | --- |
| A form service, an API | `connect-src`, and `form-action` when the form also works without JavaScript |
| Analytics, a tag manager, a chat bubble | `script-src` and `connect-src`, often `img-src` and `frame-src` too |
| A video, a map, a booking calendar | `frame-src` |

`"connect-src": "https://api.example.com"` is enough, your own address is always allowed. If the key is there already, add to it. Whatever is still blocked shows in the console of the browser. Test it with `bun run build && bun run preview`, the dev server has no policy.

## Add or remove a language

To add German, write `de.ts` in `src/words/`, with `home.de.ts` and `product.de.ts`, and list it in `src/words/index.ts`. Make a `de/` folder with one line per page, such as `<!-- page about/index.html -->` in `de/about/index.html`, and add the addresses to `config.pages`. The links in the header, search engines and a wrong address under `/de/` follow by themselves.

To remove Hungarian, delete `hu/`, the `hu.ts` files in `src/words/`, every line that ends with `hungarian`, its addresses in `config.pages`, and `tests/e2e/languages.spec.ts`. A new project made with `--english` starts without it. <!-- hungarian -->

**Skills:** `brand`, `ship`, `climb` in `.agents/skills/`.
**Outgrown?** Copying the same page a fifth time, lots of translated text, or content other people edit: use `climb` to go to `2-astro-vanilla`.
