---
name: brand
description: Turn this template into another site - a real brand from Figma, a brand book or a brief, and its own pages in place of the Paperweight demo. Use when starting a project from this template, or for "apply our brand", "match this Figma", "change the colours or fonts".
---

# Make it this project's site

The template carries a finished demo site. Its values, copy and address all have to go.

1. **Address and name.** `content/site.json`: `name`, `origin`, `locales`, and `share`, the media id of the picture that shared links show. Until `origin` is the real domain, search engines and share cards point at the demo. Then run `pnpm hosting`.
2. **Colours, type, spacing.** Edit `tokens/primitives.tokens.json` (raw values) first. Touch `tokens/semantic.tokens.json` only when a role changes. Sizes come from `fluid.config.json`, where the design file's frame widths go. Run `pnpm tokens`: it stops on contrast that is too low. Fix the value, never the check.
3. **Fonts.** The family list is in `astro.config.ts` under `fonts`. Two families at most, self-hosted. A site without Hungarian can drop the extra Hungarian files (decision 0012).
4. **Look.** Rewrite `DESIGN.md` for this brand. Agents follow it.
5. **Pages.** A project started with `--blank` has only short sample pages: write over them. Otherwise replace the copy in `content/pages/` and `content/works/`. Delete a demo page with its route key in `requiredPages`, its links in `content/shared/`, and its scenes if nothing else uses them. The browser tests and the broken-input cases need one work with a `<Scene>` in it. The tests of the demo's own sections (`hero`, `ladder`, `path`, `turntable`, `frames`, `meter`, `motion` in `tests/e2e/`) go with those sections.
6. **Files.** `public/favicon.svg`, the pictures in `content/media.json`, and the demo's `public/iv` and `public/stones`.
7. Look at the result at 390, 768 and 1440 px in both themes. Then `pnpm check`, and `pnpm shots --update-snapshots` once a person approved the new look.

Done when `grep -ri paperweight` finds nothing outside `docs/decisions/`.
