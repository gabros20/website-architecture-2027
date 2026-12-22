# Astro changes from 6.0 to 7.5

Compiled on 17 December 2026 from the official upgrade guides, the release posts and the Astro Docs MCP. Use this to recognise outdated code, tutorials or model habits. For exact current API shapes, search the docs (`search_astro_docs`).

Search for older code by its marker: legacy collections, `Astro.glob`, `ViewTransitions`, `experimental.*` flags, `astro:schema`, `remarkPlugins`, `.cjs` config.

## 7.5 (10 Dec 2026) · [post](https://astro.build/blog/astro-750/)

- Stable: `@astrojs/image-napi`, a Rust image service (`image: { service: napiImageService() }`). It has limitations compared to Sharp; Sharp remains the default.
- Stable: portable build output. `dist/` can be moved to another directory or machine.
- Experimental: `collectionStorageDrivers` (per-collection `storage`, e.g. SQLite; `getCollection({ name, content: false })`) and `collectionMetadata` (`descriptors` in `defineCollection()`, `getCollectionsMetadata()`).
- Server only: `serverIslands.routePrefix`.

## 7.4 (15 Oct 2026) · [post](https://astro.build/blog/astro-740/)

- Minimum Node.js raised to 22.22.0. The install docs in December 2026 say 22.23.4 or later.
- `astro build --timings` reports where build time goes.
- `image.service` can be `{ build, runtime }`. `@astrojs/cloudflare` handles prerendered images through the shared pipeline.
- Fonts: Astro warns when the config asks for weights, styles, subsets or formats the provider can't serve.
- Experimental: `parallelPrerender` (`true | { workers }`; ignored on Cloudflare), and `redirectPage` (`src/pages/3xx.astro` renders static redirects, including i18n redirects).

## 7.3 (3 Sep 2026) · [post](https://astro.build/blog/astro-730/)

- `astro preview --ignore-lock` starts extra, unmanaged preview servers (useful for Playwright).
- Cloudflare: `finalize()` in `@astrojs/cloudflare/fetch` for custom worker entrypoints.

## 7.2 (6 Aug 2026) · [post](https://astro.build/blog/astro-720/)

- `astro preview` gains background mode, managed with `status`, `logs` and `stop`.
- Experimental: `incrementalBuild`. A path is re-rendered only when the `cacheKey` it returns from `getStaticPaths()` changes; the cache lives in `node_modules/.astro/`.
- Server only: `session: false`.

## 7.1 (16 Jul 2026) · [post](https://astro.build/blog/astro-710/)

- CSP: hashes and resources can target `script-src-elem`, `script-src-attr`, `style-src-elem` and `style-src-attr` through `kind: 'element' | 'attribute' | 'default'` (see `security.csp.*Directive.hashes` in the config reference).
- `paginate(items, { pageSize, format })` customises the pagination URLs (useful with `build.format: 'file'`).
- `astro dev --ignore-lock`.
- `glob({ deferRender: true })` lowers memory use for large collections.
- Experimental: `collectionStorage: "chunked"`.

## 7.0 (22 Jun 2026) · [post](https://astro.build/blog/astro-7/) · [upgrade guide](https://docs.astro.build/en/guides/upgrade-to/v7/)

- Vite 8 (Rolldown); existing `esbuild` and `rollupOptions` config is converted automatically.
- Stable, so remove the `experimental` flag:
  - `rustCompiler`: the only compiler now.
  - `queuedRendering`: now the default.
  - `advancedRouting`: `src/fetch.ts` is reserved; `fetchFile` renames or disables it.
  - `logger`: now top-level, using `logHandlers`.
  - `cache` and `routeRules`: now top-level (server only).
- Rust compiler: unclosed tags are errors, invalid nesting is passed through, and CSS serialization differs slightly.
- `compressHTML` defaults to `'jsx'`: whitespace between inline elements is stripped. Use `{" "}`, or `compressHTML: true` for the old behaviour.
- Sätteri is the default Markdown and MDX processor. `@astrojs/markdown-remark` is no longer installed; remark and rehype users must install it and set `processor: unified({...})`.
- Lightning CSS minification can drop vendor prefixes; set `vite.build.cssTarget`.
- Removed: `@astrojs/db`, and the `astro:transitions` internals (`TRANSITION_*` constants, `isTransition*Event()`, `createAnimationScope()`). Use the event name strings instead.
- Deprecated: `getContainerRenderer()` from integration package roots; import it from `@astrojs/<fw>/container-renderer`.
- Agent features: background `astro dev` with `status`, `logs` and `stop`; automatic agent detection; a lock file; the `/_astro/status` health endpoint; `--json` logs.

## 6.4 (28 May 2026) · [post](https://astro.build/blog/astro-640/)

- `markdown.processor` API added. Top-level `markdown.remarkPlugins`, `rehypePlugins`, `remarkRehype`, `gfm` and `smartypants` are deprecated and will be removed in Astro 8.
- Sätteri available as an opt-in.

## 6.3 (7 May 2026) · [post](https://astro.build/blog/astro-630/)

- SVG source images are no longer rasterized by the image pipeline (`image.dangerouslyProcessSVG: true` opts back in; trusted SVGs only).
- Remote images follow up to 10 redirects, each hop checked against `image.domains` and `image.remotePatterns`.

## 6.2 (30 Apr 2026) · [post](https://astro.build/blog/astro-620/)

- `compressHTML: 'jsx'` introduced (it became the default in 7.0).
- `experimental_getFontFileURL()` from `astro:assets` (for example for OG image generation).

## 6.1 (26 Mar 2026) · [post](https://astro.build/blog/astro-610/)

- `image.service.config` sets Sharp codec defaults.
- The `markdown.smartypants` options object supports non-English quotation marks.
- i18n: `@astrojs/sitemap` includes fallback pages when `fallbackType: 'rewrite'` is used.

## 6.0 (10 Mar 2026) · [post](https://astro.build/blog/astro-6/) · [upgrade guide](https://docs.astro.build/en/guides/upgrade-to/v6/)

- Node 22.12+ (18 and 20 dropped), Vite 7, Shiki 4, Zod 4.
- Stable, so remove the `experimental` flag:
  - `csp`: now `security.csp`.
  - `fonts`: now top-level `fonts` with `<Font />`.
  - `liveContentCollections`: live collections.
  - `failOnPrerenderConflict`: now `prerenderConflictBehavior`.
- Now the default, so remove the flag: `preserveScriptOrder` (scripts and styles render in source order), `staticImportMetaEnv` (`import.meta.env` is always inlined and never coerced), `headingIdCompat` (github-slugger heading IDs).
- `z` comes from `astro/zod`; `astro:schema` and `z` from `astro:content` are deprecated.
- Removed:
  - legacy content collections and `legacy.collections` (`legacy.collectionsBackwardsCompat` is a temporary helper);
  - `<ViewTransitions />` (use `<ClientRouter />`);
  - `Astro.glob()` (use `import.meta.glob()`, which is synchronous);
  - `emitESMImage()`, the `prefetch()` `with` option, ClientRouter `handleForms`, `.cjs`/`.cts` config files, percent-encoding in routes.
- Changed defaults:
  - `i18n.routing.redirectToDefaultLocale` is `false`, and only valid with `prefixDefaultLocale: true`;
  - responsive image styles use a class and `data-astro-*` attributes (CSP-safe);
  - the default image service crops when given width and height, and never upscales.
- Other breaking changes:
  - `getStaticPaths()` params must be strings, and `Astro` is deprecated inside it;
  - an endpoint with a file extension can't be requested with a trailing slash;
  - `getImage()` throws on the client;
  - route pathnames may be partially decoded.

## Not covered by any release note (check the docs)

`astro check` behaviour, prefetch and speculation-rule changes beyond `experimental.clientPrerender`, and Zod changes after 4.0.
