---
name: astro
description: "Skill for building with the Astro web framework (current: Astro 7.x). Helps create Astro components and pages, set up content collections and loaders, configure i18n routing, fonts, images, Content Security Policy, scripts and styles, Markdown/MDX, static output and adapters, and run the CLI (including background dev servers for agents). Use when the user needs to work with Astro, mentions .astro files, astro.config, content.config.ts, static site generation (SSG), islands architecture, content collections, or deploying an Astro project."
license: MIT
metadata:
  authors: "Astro Team; updated locally for Astro 7"
  version: "0.1.0-local"
  upstream: "astrolicious/agent-skills@astro (cb4839f, March 2026)"
  updated: "2026-12-17"
  verified-against: "Astro 7.5 docs via the Astro Docs MCP, the v6 and v7 upgrade guides, and the 7.1–7.5 release posts"
---

# Astro usage guide (Astro 7.x)

**Check the docs before writing Astro code.** Model knowledge of Astro is often one or two majors behind. In order of preference:

1. The **Astro Docs MCP** tool `search_astro_docs` (server `astro-docs`, `https://mcp.docs.astro.build/mcp`), when it is connected.
2. [docs.astro.build](https://docs.astro.build) or [llms.txt](https://docs.astro.build/llms.txt).
3. The [changelog](https://github.com/withastro/astro/blob/main/packages/astro/CHANGELOG.md) for exact versions.

Search the docs especially for content collections, fonts, CSP, images, i18n, Markdown processing, routing and anything that was experimental before. See [references/changes-since-v5.md](references/changes-since-v5.md) for what changed in Astro 6.0 to 7.5.

Astro is the web framework for content-driven websites. By default it ships zero client JavaScript: `.astro` components render to HTML at build time.

---

## Versions and requirements (December 2026)

- Astro **7.x** (7.5 is current). Upgrade Astro and official integrations together with `npx @astrojs/upgrade` (or `pnpm dlx @astrojs/upgrade`).
- **Node.js 22.23.4 or later** (the docs' install page in December 2026). Astro 6 dropped Node 18 and 20, and 7.4 raised the minimum to 22.22.0. Odd-numbered Node versions are not supported; prefer the current even-numbered LTS.
- **Vite 8 (Rolldown)** is the dev server and bundler. Existing `esbuild` and `rollupOptions` Vite config is converted automatically. CSS is minified with Lightning CSS.
- **Zod 4**. Import `z` from `astro/zod`.
- The `.astro` compiler is now written in **Rust** (the only compiler since v7). It is stricter about HTML: unclosed tags are errors, and invalid nesting is no longer auto-corrected.
- **Sätteri** is the default Markdown processor (since v7); remark/rehype is opt-in.

---

## Quick reference

### Config file

The CLI looks for `astro.config.mjs`, `astro.config.js`, `astro.config.ts` or `astro.config.mts` in `./`; use `--config` for another path. CommonJS config files (`.cjs`, `.cts`) are no longer supported (removed in v6).

### CLI commands

- `npx astro dev`: start the dev server.
- `npx astro build`: build the project into `dist/`. Add `--timings` (7.4+) to see where build time goes.
- `npx astro preview`: serve the built output locally.
- `npx astro check`: type-check `.astro` files and the project. Run it before `build`.
- `npx astro add <integration>`: add an official integration or adapter and update the config (`--yes` skips the prompts).
- `npx astro sync`: regenerate types for `astro:*` modules, including content collections. Re-run it after changing collections or integrations.

### Running dev and preview servers as an agent (Astro 7)

- On macOS and Linux, when Astro detects an AI coding agent, `astro dev` and (since 7.2) `astro preview` **start in the background automatically**. Don't wrap them in `&` or `nohup`.
- A lock file (`.astro/dev.json` or `.astro/preview.json`) records the URL, port and PID. A second start prints the running server's info and exits; add `--force` to restart it.
- Manage the server with `astro dev status`, `astro dev logs` (add `-f` to follow) and `astro dev stop`. The same subcommands work for `astro preview`.
- Check readiness with `GET /_astro/status`, which returns `{"ok": true}` (dev server only).
- `--background` forces background mode (and JSON logs) anywhere; `--json` switches to JSON logs alone. Set `ASTRO_DEV_BACKGROUND=0` or `ASTRO_PREVIEW_BACKGROUND=0` to opt out.
- `--ignore-lock` (dev 7.1+, preview 7.3+) starts an extra, unmanaged server, for example a throwaway preview for Playwright. `status` and `stop` don't track it, so kill it yourself.
- Always stop servers you started before finishing a task.

### Project structure

See the [project structure docs](https://docs.astro.build/en/basics/project-structure).

- `src/pages/`: **required**. Defines routes; the file path becomes the URL.
- `src/content.config.ts`: build-time content collections.
- `src/live.config.ts`: live (runtime) content collections, used only with on-demand rendering.
- `src/middleware.ts`: middleware.
- `src/fetch.ts`: **reserved since v7** for advanced routing (a custom request pipeline). Don't use this file name for anything else, or set `fetchFile` in the config (`fetchFile: null` turns advanced routing off).
- `src/components/`, `src/layouts/`, `src/styles/`: conventions, not required.
- `public/`: copied unprocessed to the output. Images there are never optimized. Put Cloudflare `_headers` and `_redirects` files here.
- `astro.config.{mjs,ts}`, `tsconfig.json`, `package.json`.

---

## Core config options

| Option | Notes |
| --- | --- |
| `site` | The deployed URL. Required for sitemaps, canonical URLs, `getAbsoluteLocaleUrl()` and RSS. |
| `output` | `'static'` (default): every page prerendered. Pages can opt into on-demand rendering with `export const prerender = false`, which needs an adapter. |
| `trailingSlash` | `'ignore'` (default), `'always'` or `'never'`. Pick one policy and match the host. Since v6, endpoints with a file extension (`/feed.xml`) can't be requested with a trailing slash. |
| `build.format` | `'directory'` (default, `/about/index.html`), `'file'` or `'preserve'`. Must agree with `trailingSlash` and the host. |
| `compressHTML` | **Default `'jsx'` since v7**: whitespace between elements is stripped the way JSX does it, so `<span>a</span>\n<em>b</em>` renders as `ab`. Add `{" "}` where a space matters, or set `compressHTML: true` for the old HTML-aware behaviour. |
| `i18n` | Locales, default locale, routing strategy. See [i18n](#i18n-routing). |
| `fonts` | The Fonts API (stable since v6). See [Fonts](#fonts). |
| `security.csp` | Content Security Policy with automatic script and style hashes (stable since v6). See [CSP](#content-security-policy). |
| `image` | `layout`, `responsiveStyles`, `domains`, `remotePatterns`, image service. |
| `markdown.processor` | `satteri()` (default) or `unified()` from `@astrojs/markdown-remark`. |
| `prefetch` | Link prefetching. Off unless configured, or unless `<ClientRouter />` turns it on. |
| `vite` | Raw Vite config, e.g. `vite.build.cssTarget`. |

```js
// astro.config.mjs: a static, multilingual site
import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
  site: 'https://example.com',
  output: 'static',
  trailingSlash: 'always',
  i18n: {
    locales: ['hu', 'en'],
    defaultLocale: 'hu',
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Brand Sans',
      cssVariable: '--font-brand',
      options: { variants: [{ src: ['./src/assets/fonts/brand.woff2'], weight: '100 900', style: 'normal' }] },
    },
  ],
  security: { csp: true },
  vite: {
    build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'] },
  },
});
```

Check the exact provider options (for example the local `variants` shape) with the docs MCP before copying. They are the most frequently changed part of this config.

---

## Common workflows

### Creating a page

Add a file to `src/pages/`; the file name becomes the route:

```astro
---
// src/pages/index.astro
const title = 'Hello, Astro!';
---
<html lang="en">
  <head><title>{title}</title></head>
  <body>
    <h1>{title}</h1>
  </body>
</html>
```

Close every non-void tag. The Rust compiler rejects unclosed tags and passes invalid nesting (a `<div>` inside a `<p>`) through unchanged.

### Creating a component

```astro
---
// src/components/Card.astro
interface Props { title: string; body: string }
const { title, body } = Astro.props;
---
<article class="card">
  <h2>{title}</h2>
  <p>{body}</p>
</article>

<style>
  /* scoped to this component by default */
  .card { padding: 1rem; }
</style>
```

### Dynamic routes for static output

```astro
---
// src/pages/[lang]/work/[slug].astro
import { getCollection } from 'astro:content';

export async function getStaticPaths() {
  const works = await getCollection('works');
  return works.map((entry) => ({
    params: { lang: entry.data.lang, slug: entry.data.slug }, // params must be strings (numbers throw since v6)
    props: { entry },
  }));
}
const { entry } = Astro.props;
---
```

`Astro` is not available inside `getStaticPaths()` (deprecated in v6). Compute everything from the arguments and imports.

---

## Content collections

All collections use the Content Layer API with loaders. The pre-v5 legacy API was removed in v6.

```ts
// src/content.config.ts
import { defineCollection, reference } from 'astro:content';
import { z } from 'astro/zod';            // not from 'astro:content' or 'astro:schema' (deprecated in v6)
import { glob, file } from 'astro/loaders';

const works = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './content/works' }),
  schema: ({ image }) => z.object({
    title: z.string(),
    slug: z.string(),
    year: z.number(),
    cover: image().optional(),
    client: reference('clients'),
  }),
});

const clients = defineCollection({
  loader: file('content/shared/clients.json'),
  schema: z.object({ id: z.string(), name: z.string() }),
});

export const collections = { works, clients };
```

- Query with `getCollection()`, `getEntry()` and `render()` from `astro:content`. `Astro.glob()` was removed in v6; use collections or `import.meta.glob()` (synchronous, `{ eager: true }`).
- Zod 4 changes: string formats are top-level (`z.email()`, `z.url()`); custom messages use `{ error: '…' }`, not `{ message }`; `.default()` must match the output type after transforms.
- Schema types are inferred, not generated. Run `astro sync` after changing a schema if types look stale.
- Large collections: `glob({ ..., deferRender: true })` (7.1+) lowers memory use at sync time. `experimental.incrementalBuild` (7.2+) re-renders only paths whose `getStaticPaths()` entry returns a changed `cacheKey` (for example `entry.digest`).
- Live collections (`defineLiveCollection` in `src/live.config.ts`, queried with `getLiveCollection()` and `getLiveEntry()`) fetch at request time. They only work on on-demand rendered pages, so a fully static site doesn't use them.

---

## i18n routing

- `prefixDefaultLocale: true` puts every locale under its prefix (`/hu/…`, `/en/…`). Page files must then live under `src/pages/[lang]/…` or per-locale folders.
- `redirectToDefaultLocale` has **defaulted to `false` since v6** and only works with `prefixDefaultLocale: true`. In static output the root redirect is an HTML page; prefer a host-level redirect (`public/_redirects`) when the host supports one.
- `fallback` serves another locale's page when a translation is missing (`fallbackType: 'redirect' | 'rewrite'`). Leave it unset if a missing translation should fail.
- Helpers from `astro:i18n`: `getRelativeLocaleUrl(locale, path)`, `getAbsoluteLocaleUrl()`, `getRelativeLocaleUrlList()`, `getPathByLocale()`, `getLocaleByPath()`. They add the **locale prefix only** and don't translate path segments (`/hu/munkak/` vs `/en/work/`). Keep a route map for localized segments.
- Set `<html lang>` on every page and emit reciprocal `hreflang` links yourself; Astro doesn't add them.
- `experimental.redirectPage` (7.4+) lets `src/pages/3xx.astro` render static redirect pages, including i18n redirects, so they can be translated and branded.

---

## Fonts

The Fonts API is stable (configured under `fonts`, not `experimental.fonts`). It downloads, subsets, self-hosts and preloads fonts, and generates metric-matched fallbacks to reduce layout shift.

- Providers come from `fontProviders` in `astro/config`: `local()`, `google()`, `fontsource()`, `bunny()`, `fontshare()`, `adobe({ id })`, `npm()`, `googleicons()`.
- Each family needs `provider`, `name` and `cssVariable`; optional `weights`, `styles`, `subsets`, `fallbacks` (default `["sans-serif"]`). Since 7.4 Astro warns when you ask for weights, styles or subsets the provider can't serve; treat that warning as an error (for Hungarian, check that `latin-ext` covers ő and ű).
- Render it in the `<head>`: `import { Font } from 'astro:assets'` then `<Font cssVariable="--font-brand" preload />`. Preload only fonts used above the fold.
- Use it in CSS: `font-family: var(--font-brand);`.

---

## Images

- Use `<Image />` and `<Picture />` from `astro:assets` with images imported from `src/` or in an `image()` schema field. Images in `public/` are not optimized.
- Remote images need `image.domains` or `image.remotePatterns`.
- Responsive images: set `layout` (`'constrained' | 'full-width' | 'fixed' | 'none'`) per image or globally with `image.layout`, and enable `image.responsiveStyles: true` unless you style images yourself. Since v6 these styles come from a build-time class plus `data-astro-fit` and `data-astro-pos` attributes, not inline styles, which keeps them CSP-compatible.
- Since v6 the default service crops when both `width` and `height` are given (no `fit` needed) and **never upscales**.
- Since 6.3, **SVG source images are not rasterized** by the pipeline (`image.dangerouslyProcessSVG: true` opts back in; only do this for trusted SVGs). Importing an SVG as a component still works.
- Sharp is the default service; set global codec defaults with `image.service.config` (6.1+). `@astrojs/image-napi` (7.5, `napiImageService()`) is a Rust alternative with some limitations, and `image.service` can be split into `{ build, runtime }` (7.4+).
- `getImage()` throws on the client; call it only in frontmatter or server code.
- Prerendered pages generate every variant at build time; with many images, cache `node_modules/.astro` in CI.

---

## Scripts and styles

- A `<script>` with no attributes (other than `src`) is **processed**: TypeScript, bundled imports, `type="module"`, deduplicated per page, and inlined when small.
- Any other attribute, or `is:inline`, leaves the script unprocessed and repeats it for every component instance.
- Since v6, `<script>` and `<style>` tags render **in source order**.
- `<style>` is scoped to the component by default; use `is:global` or `:global()` to escape. `build.inlineStylesheets` controls inlining (`'auto'` by default).
- Production CSS is minified by Lightning CSS (Vite 8), which can drop vendor prefixes. Set `vite.build.cssTarget` to the browsers you support.
- `import.meta.env` values are always inlined at build time and never type-coerced (since v6). Compare strings yourself: `import.meta.env.FLAG === 'true'`.

---

## Content Security Policy

- Turn it on with `security: { csp: true }`, or pass an object with `scriptDirective`, `styleDirective` and `directives`. Astro hashes its processed scripts and styles and emits a `<meta http-equiv="content-security-policy">` per page.
- Extra hashes (`sha256-`, `sha384-` or `sha512-` prefix) go in `scriptDirective.hashes` or `styleDirective.hashes`. Since 7.1 an entry can be `{ hash, kind: 'element' | 'attribute' | 'default' }` to target `*-src-elem` or `*-src-attr`.
- Limitations: **not supported together with `<ClientRouter />`**; Shiki's inline styles are incompatible (use `<Prism />`); external scripts and styles need your own hashes; adding `'unsafe-inline'` to a directive disables its hashes.
- CSP is not applied in `astro dev`. Test it with `astro build` and `astro preview`.

---

## Markdown and MDX

- Sätteri renders `.md` and `.mdx` by default. GFM, smart punctuation and heading IDs are on; further features (directives, math, heading attributes and more) are switched on with `markdown.processor: satteri({ features: {...} })` from `@astrojs/markdown-satteri`. It takes mdast and hast plugins written for Sätteri, not remark or rehype plugins.
- To keep remark and rehype plugins, install `@astrojs/markdown-remark` and set `markdown.processor: unified({ remarkPlugins, rehypePlugins })`. The top-level `markdown.remarkPlugins`, `rehypePlugins`, `remarkRehype`, `gfm` and `smartypants` options have been deprecated since 6.4, will be removed in Astro 8, and in 7 already need that package.
- Sätteri's `smartPunctuation` only takes on/off switches (`{ quotes, dashes, ellipses }`). It always produces English curly quotes, and `--` becomes an em dash. For other languages' quotation marks (for example Hungarian „…”), turn `quotes` (and `dashes`) off and type the characters in the source, or use `unified()`, whose `smartypants` options accept custom quote characters.
- Sätteri passes raw HTML in Markdown through verbatim by default (`features.rawHtml: true` only reparses it into HAST). It does not sanitize anything. To forbid raw HTML, lint the content or write a hast plugin.
- `compressHTML: true` (the HTML-aware mode used before v7) is still supported, if JSX whitespace rules are too easy to get wrong in text-heavy templates.
- Heading IDs follow `github-slugger` (since v6): headings ending in special characters keep a trailing hyphen.
- MDX: `npx astro add mdx`. MDX files can import and render components and **run code at build time**. Treat MDX from untrusted editors as code.

---

## View transitions and prefetch

- Prefer native cross-document view transitions (`@view-transition { navigation: auto; }` in CSS) for multi-page sites. They need no JavaScript and work with CSP.
- `<ClientRouter />` from `astro:transitions` (the old `<ViewTransitions />` was removed in v6) turns the site into client-side navigation. It adds `transition:persist`, `transition:name` and the lifecycle events `astro:before-preparation`, `astro:after-preparation`, `astro:before-swap`, `astro:after-swap` and `astro:page-load`. Scripts must re-initialize on `astro:page-load`. The `TRANSITION_*` constants and `createAnimationScope()` were removed in v7; use the event name strings.
- `prefetch: { prefetchAll, defaultStrategy: 'hover' | 'tap' | 'viewport' | 'load' }` with `data-astro-prefetch` on links. `experimental.clientPrerender` switches prefetching to Speculation Rules. Static speculation rules written into the layout need no Astro JavaScript.

---

## Deploying

- A fully static site (`output: 'static'` with no `prerender = false` pages) needs **no adapter**. Deploy `dist/`.
- An adapter is needed only for on-demand rendering: `npx astro add cloudflare` (also `node`, `vercel`, `netlify`).
- Cloudflare: Workers static assets is the recommended target (not Pages). Astro's guide deploys with the Cloudflare CLI `cf` (`npm install cf@latest --save-dev`). Static headers and redirects go in `public/_headers` and `public/_redirects`.
- Deploy checklist: `astro check`, `astro build`, confirm `dist/` is non-empty, then deploy that exact output.

Adapters: [Node](https://docs.astro.build/en/guides/integrations-guide/node) · [Cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare) · [Netlify](https://docs.astro.build/en/guides/integrations-guide/netlify) · [Vercel](https://docs.astro.build/en/guides/integrations-guide/vercel) · [Community adapters](https://astro.build/integrations/2/?search=&categories%5B%5D=adapters)

---

## Upgrade gotchas checklist

When code or an older tutorial looks wrong, check these first:

1. `import { z } from 'astro/zod'`, not from `astro:content` or `astro:schema`.
2. No `Astro.glob()`, no `<ViewTransitions />`, no `legacy.collections`, no `.cjs` config.
3. No `experimental.csp`, `fonts`, `liveContentCollections`, `rustCompiler`, `queuedRendering`, `advancedRouting`, `cache`, `routeRules` or `logger`: these are stable now, so move them to the top level or delete them.
4. Missing spaces between inline elements → `compressHTML: 'jsx'` default.
5. Build errors about unclosed tags → the Rust compiler. Close the tags.
6. A remark or rehype plugin silently ignored → Sätteri is the default processor.
7. Missing `-webkit-` prefixes in production → set `vite.build.cssTarget`.
8. `src/fetch.ts` behaving strangely → reserved for advanced routing.
9. `getStaticPaths()` params must be strings.
10. `@astrojs/db` was removed in v7.
11. An SVG `<Image>` comes out unoptimized → SVG rasterization is off since 6.3.
12. Build warnings about unavailable font weights or subsets → fix the font config (7.4+).

## Resources

- [Docs](https://docs.astro.build) · [Config reference](https://docs.astro.build/en/reference/configuration-reference/) · [CLI reference](https://docs.astro.build/en/reference/cli-reference/) · [llms.txt](https://docs.astro.build/llms.txt)
- [Upgrade to v7](https://docs.astro.build/en/guides/upgrade-to/v7/) · [Upgrade to v6](https://docs.astro.build/en/guides/upgrade-to/v6/) · [Changelog](https://github.com/withastro/astro/blob/main/packages/astro/CHANGELOG.md)
- [Building Astro sites with AI tools](https://docs.astro.build/en/guides/build-with-ai/) (Docs MCP, background mode)
- [GitHub](https://github.com/withastro/astro)
