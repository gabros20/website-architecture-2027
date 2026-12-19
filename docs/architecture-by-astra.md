# Studio website • Architecture and implementation specification

**Proposed v1.0 · 17 December 2026 · Engineering, design and editorial**  
Decision owner: studio leadership. Implementation owner: engineering lead. Acceptance requires a designer and a native speaker for each published language. These are proposed responsibilities. This document describes the build to implement and test.

## 1. Decision and scope

Deliver a static, multilingual, multi-page website. Use Astro for templates, local collections, image variants and route generation. Vite compiles TypeScript and splits browser modules. Visitors receive semantic HTML, native CSS, optimized media and optional JavaScript. Git records content, translations, layout, configuration and media references. A static host must serve the complete public site without an Astro process, CMS API, database or Go server.

**Pilot first.** Use English and Hungarian as sample locales. Implement a homepage, a case study and a contact page in each. The same six pages form the plain HTML baseline for comparison. Add the remaining studio routes, locales and content only after the pilot review. Before migration, confirm actual languages, existing URLs, contact provider, analytics requirements, asset rights and hosting.

**Scope boundaries**

- Build one shared header, one case template, one footer, one design system and one optional interactive case scene. Avoid installing unused engines. Use the same scene implementation in both pilots.
- Use ordinary links and full document navigation. Native cross-document view transitions are optional after the baseline works. Defer a client router until a signed-off experience must retain live audio or a renderer across pages.
- A contact address is sufficient for the pilot. Preserve any existing production form before cutover. A private endpoint or existing form service can handle submissions separately.
- Keep dedicated single-file HTML for handoffs, visual proofs and standalone campaigns. An independent React application can coexist if the business later needs authenticated workflows. A multilingual brochure site alone creates no requirement for Go or Next.js.

### System boundaries

| Area | Owns | Dependency rule |
| --- | --- | --- |
| Content | Copy, translation keys, slugs, image descriptions, project facts | Local Markdown and JSON. No engine imports. |
| Presentation | Tokens, typography, layouts, components, accessible markup | Plain CSS. Astro templates compose reusable HTML. |
| Build | File validation, URL map, head tags, image processing, site indexes | Put framework-specific imports here and in templates. |
| Experience | Optional motion and rendering | Native TypeScript modules accept DOM nodes and data. Keep Astro imports out. |
| Delivery | Static output, headers, redirects, immutable media | Host-specific configuration stays outside the content model. |
| Editing | Agent tools, visual editing, previews | No editing scripts, source maps with private content, tokens or draft files in the release. |

Changing the static generator would require rewriting layouts, collection loaders, route and asset plumbing, and any Astro-specific MDX bindings. Reuse plain content, CSS, scene modules, media manifests, URL fixtures and browser tests. Maintain a small standalone HTML test page that mounts the chosen scene without Astro to check this boundary.

## 2. Bootstrap and file ownership

Create a minimal Astro project. Set static output, strict TypeScript and trailing slashes. Pin a compatible supported Node version, pnpm version and exact resolved dependencies with a committed lockfile. Record versions in the pilot results. Install Astro, the diagnostics tool and TypeScript, Playwright and axe. Add the MDX integration when the first reviewed feature needs it. Configure only the selected scene dependency.

| Proposed path | Purpose |
| --- | --- |
| `AGENTS.md` | Short editing rules, verification commands, pointers to the following files |
| `DESIGN.md` | Art direction, composition, copy length examples, crop rules and motion principles |
| `docs/architecture.md` | This decision, known tradeoffs, engine inventory, deployment and recovery |
| `src/content.config.ts` | Local glob loaders and Zod schemas for projects and pages |
| `src/content/work/forma/{en,hu}.md` | A localized entry per project and language |
| `src/content/pages/{home,contact}/{en,hu}.md` | Page copy and metadata |
| `src/data/projects/forma.json` | Shared project facts and media IDs |
| `src/data/site.json` | Navigation keys, enabled locales, required pages and featured IDs |
| `src/i18n/{en,hu}.json` | UI strings and translated section paths |
| `src/assets/work/forma/` | Local responsive image inputs and static scene posters |
| `src/lib/routes.ts` | Pure mapping from validated records to localized URLs and alternates |
| `src/lib/collections.ts` | Astro adapter that reads collections and applies publication filters |
| `src/pages/index.astro` | Language chooser at the root for a new domain |
| `src/pages/[lang]/index.astro` | Localized homepage |
| `src/pages/[lang]/[slug].astro` | Localized single-segment pages such as contact |
| `src/pages/[lang]/[section]/[slug].astro` | Localized projects and later journal entries |
| `src/layouts/Base.astro` | HTML shell, common navigation, head metadata and base CSS only |
| `src/components/` | One folder per substantial component with template, CSS and optional behavior |
| `src/design/` | Reset, CSS tokens, typography, layout primitives and utilities |
| `src/scenes/` and `src/engines/` | Scene-specific code and optional vendor integrations |
| `scripts/` and `tests/` | Validation, asset preparation, browser tests and migration checks |

Brace notation above denotes multiple files. Generated HTML lives in `dist/`. Never hand-edit it. Keep confidential media, original CMS dumps and credentials outside the public directory and published artifacts.

### Proposed Astro configuration

```js
// astro.config.mjs — set the real production origin before release
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://studio.example',
  output: 'static',
  trailingSlash: 'always',
  prefetch: false,
  i18n: {
    locales: ['en', 'hu'],
    defaultLocale: 'en',
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: false
    }
  }
})
```

Derive the final locale list and default from one shared config file. Validate that the production origin is configured. The root chooser and locale-prefixed URLs are pilot defaults. Preserve existing indexed URLs wherever practical and document any necessary redirect before cutover. Keep `<ClientRouter />` out of the base layout. Do not configure framework hydration globally.

## 3. Content, translations and routes

### Example records for a fictional project

Shared facts in `src/data/projects/forma.json`

```json
{
  "id": "forma",
  "year": 2026,
  "services": ["identity", "digital"],
  "poster": "forma-cover",
  "experience": "ink-reveal",
  "theme": "ink"
}
```

Localized copy in `src/content/work/forma/en.md`

```markdown
---
title: Forma identity
slug: forma-identity
description: A visual identity for an independent print studio.
posterAlt: Black Forma lettering on a folded ivory brochure
status: published
---

## A mark that works in print

The first proof was printed on a single folded sheet.
```

Corresponding `src/content/work/forma/hu.md`

```markdown
---
title: A Forma arculata
slug: forma-arculat
description: Egy független nyomdastúdió új vizuális arculata.
posterAlt: Fekete Forma felirat egy összehajtott, elefántcsontszínű prospektuson
status: published
---

## Nyomtatásban is működő embléma

Az első próbanyomat egyetlen összehajtott lapra készült.
```

**Contract.** Derive project ID and locale from the path. Normalize a project entry to `{ kind, id, locale, slug, title, description, posterAlt, status, body }`. Join it to its project record by ID. Store prices, years, service keys and media references once. Translate title, body, image descriptions, service labels and SEO copy per locale. Renaming a title leaves its slug untouched.

- Define a build-time collection with a local glob over the relevant files. Validate frontmatter, shared JSON and UI dictionaries. Require a supported locale, stable ID, valid status, nonempty visible title, a unique URL and an approved theme and experience. Reject slashes, traversal and empty slug segments. Normalize case and trailing slashes before checking duplicates.
- Resolve local poster IDs against a build-only image map. Reject missing or ambiguous assets. Use `image()` for relative image fields when the schema stores a direct local path instead. Include localized captions and transcripts for meaningful media. Decorative duplicates may use empty alt text.
- Default to Markdown. Restrict rich compositions to reviewed MDX entries with a curated set of components such as `MediaPair` and `Reel`. MDX can execute at build time. A component list is a consistency aid, not a security boundary. Restrict nontechnical contributors to safe data fields and Markdown with raw HTML disabled or sanitized. Keep scripts and arbitrary imports out of the editor.
- A one-off art-directed page may have a dedicated template. Avoid nested configuration that attempts to describe an entire programming language or arbitrary CSS.

### URL contract

| Logical key | English | Hungarian |
| --- | --- | --- |
| `page:home` | `/en/` | `/hu/` |
| `page:contact` | `/en/contact/` | `/hu/kapcsolat/` |
| `work:forma` | `/en/work/forma-identity/` | `/hu/munkak/forma-arculat/` |

1. Read all records at build time. Select published entries. Group by kind and ID, then locale. Require every pilot entry in both languages.
2. Build one URL map from the localized section segment, page slug and locale. Generate the route parameters in `getStaticPaths()` from this map. Use the same map for navigation, featured links, canonical URLs, language switches and sitemap URLs. Do not replace language prefixes in strings.
3. Render the relevant dictionary into HTML at build time. Set the document language, translated title, description, social metadata, self-canonical URL and reciprocal absolute `hreflang` links including self. Use `x-default` for the neutral home chooser if appropriate. Link to the corresponding translated page using native language names.
4. Production policy after pilot: require core pages and UI strings in every enabled locale. Optional projects may exist in fewer locales. Omit unpublished alternates, links and sitemap entries. Never silently serve an English project under a Hungarian URL. Return a real 404 for unknown paths.
5. Check for changes to source-language copy since the last reviewed translation using a stored source digest or Git revision. Report stale translations separately from missing ones. Agents prepare translations against a glossary. A human approves copy before publication. Keep the existing approved version live until its replacement is ready.

Use local preview or authenticated staging for drafts. Exclude them from public routes, generated indexes, search, feeds, social images and sitemap. Do not put draft media in a globally copied public folder.

## 4. Design and interaction contracts

**HTML first.** Landmarks, headings, project names, meaningful text, language links, contact information and calls to action must be present in built HTML. Use real links, buttons and native form controls. The default state is visible and usable before any animation runs. Use system fallbacks for fonts. Set dimensions or aspect ratios on all media.

**CSS ownership.** Load reset, tokens, essential typography and layout primitives from the shell. Declare `@layer reset, tokens, base, layout, components, utilities;` once. Place component styles in their own layer and import them in the consuming component. Use semantic custom properties for colors, spacing, type, motion and focus. Let projects choose defined themes. CSS holds values and `DESIGN.md` documents how to use them. Use a development-only specimen page with long German or Hungarian headings, real images, empty optional fields, keyboard focus, light and dark themes, narrow cards and reduced motion. Exclude the page from production routes.

**JavaScript ownership.** A behavior belongs to the component that needs it. Prefer one small ES module. Use a light-DOM custom element for repeated independent instances. Do not call `attachShadow()` in authored components. Check third-party embeds separately and use direct canvas APIs if full styling control is required. TypeScript compiles away. No React runtime, global animation bundle, SPA router or browser translation library in the pilot.

### Loading rules

| Phase | Fetch | Verify |
| --- | --- | --- |
| Common shell | Shared styles and genuinely common behavior | No scene imports or vendor preloads |
| Page entry | Semantic HTML, essential route CSS and small behavior | First view is complete without JavaScript |
| Near viewport | Opted-in lightweight enhancement via dynamic import | Do not fetch a scene or WASM beyond the configured margin |
| Deliberate interaction | Costly scene, audio or model after a named button press | Before activation, show the optimized poster and load no engine bytes |

A component may share CSS and small script loaders with another instance. Conditional markup alone cannot guarantee asset isolation. Use explicit imports inside a guarded loading function. Do not create a barrel module that statically imports every engine. Keep shared dynamic route templates free of top-level imports of heavy browser packages. Check emitted HTML, inlined code, module preloads, shared chunks and browser network logs on the production build. Count third-party requests too.

### Replaceable scene boundary

Store a **creative intent** such as `ink-reveal` in the project record. A code-owned mapping selects one implementation. To replace OGL with a different library, change the implementation and assets, preserving the public experience ID and fallback. Artists may need to reauthor models, materials or state machines. Library-specific formats are not interchangeable.

```ts
// Proposed interface for a scene that can be paused and resumed
export type Scene = {
  pause(): void
  resume(): void
  destroy(): void
}

export type SceneOptions = {
  host: HTMLElement
  signal: AbortSignal
  assetUrl: string
}

export type SceneModule = {
  mount(options: SceneOptions): Promise<Scene>
}

// Example registry. Only include implemented experiences.
export const scenes = {
  'ink-reveal': () => import('../scenes/ink-reveal/index')
} satisfies Record<string, () => Promise<SceneModule>>
```

1. Render an optimized poster, text and optional activation button. A decorative canvas is hidden from assistive technology. A meaningful interactive experience provides equivalent content and usable DOM controls.
2. Check reduced motion and capabilities before starting. Use a button for the pilot effect. For later automatic enhancements, observe visibility and pause when offscreen or hidden. An unsupported browser keeps the poster.
3. Guard against duplicate loads. Import the selected implementation after its trigger. Abort obsolete requests and check connection and cancellation again after each await. The module handles resizing and cleanup of a partially initialized scene.
4. Resolve `mount` after the first valid frame. Only then reveal the canvas. Catch errors, keep the poster, restore controls and expose a retry where appropriate. Restore the poster on context loss. Stop work on a live motion-preference change.
5. On removal abort pending work, detach observers and listeners, cancel timers and dispose GPU resources. Make destruction idempotent. Handle page suspension and restoration. Repeated navigation or activation must not multiply loops.
6. Coordinate scroll-dependent effects under one clock. If adding Lenis to GSAP, disable automatic Lenis RAF and step it from the shared ticker in milliseconds. Use elapsed time. Respect touch, anchors, keyboard scrolling and history. Let self-managed engines use their supported pause API.

| Need | Start with | Escalation rule |
| --- | --- | --- |
| Transitions and simple scroll reveals | CSS, Web Animations API | GSAP and ScrollTrigger only for coordinated timelines or precise pinning |
| Smooth scrolling | Native scroll | Trial Lenis only if device testing shows an improvement |
| Simple drawing or shader | SVG, Canvas 2D or OGL | Profile pixel count, postprocessing passes and GPU memory |
| Interactive 3D | Three.js WebGL 2 and GLSL | Compare WebGPU and TSL on cold startup and frame pacing before adopting |
| Designer-authored animation | Rive runtime and .riv, or Spline runtime and .splinecode | Load runtime, scene, textures, fonts and WASM together on demand |
| Custom simulation | Native JavaScript | Benchmark Animato WASM for heavy math on representative hardware |

Start at native or capped resolution and reduce drawing-buffer pixels or effects on constrained devices. A 1440 × 900 viewport draws 5.18 million pixels per pass at DPR 2 and 2.92 million at DPR 1.5. This 44% reduction does not guarantee a proportional improvement in frame rate.

## 5. Human and agent editing

**Routine workflow.** One task per branch. Give parallel contributors separate worktrees. A designer can edit Markdown using a text editor with a live local preview. Trial one local in-page editor with a clean branch. Test a heading with an inline link, an image and alt change, and prose beside an embedded component. Reject any tool that alters unrelated fields or leaks editor code into production. Keep writable development tools on a trusted local interface.

- Trial [Astro Dev Edit](https://github.com/janjcwebtech/astro-dev-edit) or [Astro WYSIWYG](https://github.com/pbjorklund/astro-wysiwyg). Verify compatibility with pinned versions and actual schema shapes. Keep local text editing operational if the integration is removed.
- For remote nontechnical editors, optionally map approved fields to [Pages CMS](https://pagescms.org/docs/integrations/astro/). Saves commit immediately to the selected GitHub branch. Use an editorial branch with a protected production branch. Its [official MCP service](https://pagescms.org/docs/mcp/) is hosted. Treat it as optional.
- Agents with a checkout use file search, Git and pnpm first. Use Playwright for repeatable checks, Chrome DevTools for traces, Figma MCP for supplied frames and a docs connector for version questions. Keep permitted tools and write access narrow. No agent needs production credentials for ordinary edits.
- Record the preview URL, short change summary, affected locales, screenshots, test status, budget deltas and outstanding human checks in the pull request. The designer reviews visual quality, a language reviewer signs off copy, and engineering approves deployment.

### Starter rules for AGENTS.md

- Locate the source entry and nearby component before editing. Preserve IDs and slugs. Keep generated output untouched.
- Reuse existing tokens, templates and experience IDs. Explain the cost and removal path of a new dependency.
- Keep shared facts separate from translated prose. Update all affected language keys or report a stale translation.
- Keep essential content visible with scripts disabled. Avoid global imports of scene code.
- Run the relevant focused checks and then `pnpm verify`. Report untested behavior honestly. Keep release approval with the team.

## 6. Build, budgets and proof

Define these project commands and document their behavior. They are implementation requirements, not commands already installed in a repository.

| Command | Required behavior |
| --- | --- |
| `pnpm dev` | Local preview with optional private editing mode |
| `pnpm check` | Astro diagnostics, strict TypeScript and content validation |
| `pnpm i18n:check` | Validate required variants, coverage, URL collisions and referenced keys. Report stale copy. |
| `pnpm build` | Produce a clean static release in `dist/`. Fail on unpublished records referenced by required public content. |
| `pnpm test:site` | Serve built files and check routes, links, language metadata, screenshots, accessibility and request logs |
| `pnpm verify` | Run checks, build once and test that exact output. Return nonzero on any release blocker. |

### Proposed pilot gates

| Measure | Target and method |
| --- | --- |
| Base cost | Zero UI framework runtime and zero editor code. ≤15 KB shared CSS. Report route-specific CSS separately. |
| Initial JS | Contact ≤10 KB, case study ≤25 KB before activation, homepage ≤50 KB. Aim for zero on straightforward pages. Include inline scripts and third-party code. |
| Deferred assets | Contact and ordinary pages request no scene engine, WASM or 3D assets. An inactive case requests none of its deferred engine. List actual scene bytes after activation and approve a separate cap before launch. |
| Lighthouse | Pilot target ≥90 for median mobile Performance over five cold runs per representative page. Target 100 automated Accessibility and investigate every failure. Record tool version, throttling and variability. |
| Real visitors | After launch, check 75th-percentile LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1 separately for mobile and desktop when the sample is adequate. |
| Motion | Inspect a repeatable 10-second scroll on iPhone Safari and mid-range Android Chrome. Record time to first scene frame, slow frames, p95 frame interval, input response and sustained behavior. A 60 Hz frame has 16.7 ms and 120 Hz has 8.3 ms for all work. |
| Accessibility | Target WCAG 2.2 AA. Require keyboard access, visible focus, contrast, zoom, language tags, sensible reading order, motion controls and manual screen-reader checks. An automated score alone cannot establish compliance. |

Use decimal KB. For build budgets use consistent gzip compression on each first-party resource, including extracted inline blocks. Record cold-cache transfer from the deployed preview separately and identify the content encoding. Do not treat JavaScript budgets as total page weight. Report HTML, CSS, JS, fonts, images, WASM, video and models individually. Include deferred and cached scenarios in a separate row.

### Test fixtures and failure cases

| Test | Pass condition |
| --- | --- |
| Build the six URLs plus the neutral root | Each returns expected HTML and language with scripts disabled. An unknown URL returns HTTP 404. |
| Add one shared header link | One definition and two labels produce the correct localized link on all six pilot pages. |
| Remove a required Hungarian label, duplicate a slug or break a media ID | Each fixture independently fails verification and identifies the relevant file or key. |
| Switch language from the case | Correct counterpart loads with reciprocal absolute alternates and matching self-canonical URL. |
| Publish only one variant of an optional later project | No broken language switch, alternate URL, sitemap entry or draft leak. |
| Block JavaScript, the model request or WebGL | Poster, text, controls and contact path remain usable. |
| Enable reduced motion, then change it while a scene runs | No nonessential autoplay. Running motion stops or switches to the static equivalent. |
| Repeat activation and navigation ten times | No accumulating canvases, listeners or animation loops. Inspect traces and GPU usage manually. |
| Try a 320 px viewport, desktop, zoom and keyboard-only use | No clipped translations or trapped focus. Verify text alternatives, forms and controls manually. |
| Roll back a release including a changed poster | Previous HTML references the previous media and renders correctly. |

## 7. Pilot, deployment and recovery

**Comparison.** Create the same six localized pages using plain HTML files and the Astro implementation. Use the same art, CSS, scene module, host and device settings. Record one-time setup separately. Give both implementations the same editing tasks. Compare time to make and review each change, defects caught, acceptance failures and delivered bytes. Let both use the same agent assistance. The report's 20 × 3 example is illustrative. Avoid extrapolating a small trial into a guaranteed saving.

| Pilot result to fill in | Plain HTML | Astro |
| --- | --- | --- |
| Initial setup and first build | Pending | Pending |
| Navigation edit and review time, changed files | Pending | Pending |
| Translation error caught and diagnostic quality | Pending | Pending |
| Designer correction, source diff and preview quality | Pending | Pending |
| Contact and case initial KB, deferred KB | Pending | Pending |
| Five-run mobile median and spread, real-device findings | Pending | Pending |
| Recovery drill and previous asset availability | Pending | Pending |

**Go / no-go.** Proceed if recurring review becomes simpler, required checks pass, the human editing flow is usable and recovery succeeds. Explain any measurable loading regression and resolve it before migration. Retain the plain HTML workflow if the build adds maintenance with no material improvement in review effort or error detection.

1. **Inventory.** Export existing content and media into an immutable backup. Capture old URLs, languages, SEO tags, redirects, form destinations, analytics, consent behavior, social cards and ownership of externally hosted assets.
2. **Implement and test.** Complete one translated vertical slice, then finish the six-page pilot. Run the evidence table above. Keep the existing website live.
3. **Migrate.** After approval, convert remaining records with an idempotent script. Reconcile exported and generated URLs by locale. Map permanent redirects for changed URLs, avoid chains and verify representative pages side by side.
4. **Deploy.** Use one required verification job per change. Publish the exact checked artifact to a protected preview. Promote the approved commit and verified output to static hosting, for example Cloudflare Workers Static Assets. If the host rebuilds, verify the release manifest matches the checked output. Keep HTML revalidatable and cache fingerprinted assets immutably. Configure true 404 responses and test trailing slashes.
5. **Protect media and forms.** Keep optimized source images and posters in Git. Place large models and video under versioned object keys, such as Cloudflare R2. Never overwrite an old key. Verify response types, CORS and actual asset URLs in staging. Keep prior assets for the rollback window. Preserve form submissions through an isolated endpoint with server-side validation, abuse controls and secrets outside the client bundle. Exercise success and failure with a test recipient.
6. **Cut over.** Rehearse restoring the previous deployment before switching traffic. Freeze edits briefly, import the last changes, verify production canonical URLs, language navigation, redirects, representative media and forms, then obtain release approval. Monitor 404s, browser errors and form failures. Revert to the known good release and matching media on critical breakage. Keep the old CMS backup until recovery is proven.

### References for implementation

- [Astro components](https://docs.astro.build/en/basics/astro-components/) · [Collections](https://docs.astro.build/en/guides/content-collections/) · [Routing](https://docs.astro.build/en/guides/routing/) · [Locales](https://docs.astro.build/en/guides/internationalization/) · [MDX](https://docs.astro.build/en/guides/integrations-guide/mdx/)
- [Astro CSS output](https://docs.astro.build/en/guides/styling/) · [Scripts](https://docs.astro.build/en/guides/client-side-scripts/) · [Images](https://docs.astro.build/en/guides/images/) · [Vite build options](https://vite.dev/config/build-options)
- [Google on localized URLs](https://developers.google.com/search/docs/specialty/international/localized-versions) · [Site moves](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes) · [Web Vitals](https://web.dev/articles/vitals)
- [Three.js rendering on demand](https://threejs.org/manual/pages/rendering-on-demand.html) · [WebGPU migration](https://threejs.org/manual/pages/webgpurenderer) · [Rive](https://github.com/rive-app/rive-wasm) · [Spline](https://docs.spline.design/exporting-your-scene/web/exporting-as-code) · [Animato](https://github.com/AarambhDevHub/animato)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Playwright accessibility](https://playwright.dev/docs/accessibility-testing) · [Lighthouse scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring) · [Cloudflare static HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/)

