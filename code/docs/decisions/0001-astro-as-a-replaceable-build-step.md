# 0001: Astro as a replaceable build step

**Context.** The site is static, bilingual and content-led, with a few rich scenes. Framework runtimes cost
JavaScript on every page; measured on a test page, Next.js shipped 114 KB brotli of framework code before any of
ours, Astro shipped none.

**Decision.** Astro 7 builds the pages. Only `src/`, `astro.config.ts` and `src/content.config.ts` may use Astro.
Content, schemas (`zod`), `lib/`, tokens, styles and the runtime kit are framework-free and lint-enforced.

**Consequences.** Replacing Astro means rewriting `src/` only. The kit is plain JS with JSDoc so it runs from
source (`tests/boundary/standalone.html`). Some Astro conveniences (client islands, the client router) are out.
