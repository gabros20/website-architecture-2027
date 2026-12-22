# AGENTS.md

The index of the collection: what the six templates are, which one fits, and a way into each demo. Made with `bun run new single-html site --blank`, so everything in [its instructions](../templates/0-single-html/AGENTS.md) holds here. This file has only the differences.

| File | What is in it |
| --- | --- |
| `public/index.html` | The page. Edit only below `/* This page */`, and never between `:start` and `:end` marks |
| `scripts/page.ts` | Writes the staircase, the six demos and the comparisons into the page. Names come from `../templates.json`, figures from `demos.json` and `../bench/` |
| `scripts/demos.ts` | Builds and opens all six demos, weighs their first page and takes the pictures in `public/shots/` |
| `package.json` → `config.hosting.redirects` | Where `/astro` and the other short addresses lead. The only place with the addresses of the demos |

| Command | When |
| --- | --- |
| `bun run demos` | A demo changed. `bun run demos astro --built` does one, without building it again |
| `bun run generate` | After any edit of the page, a figure or a redirect |
| `bun run check` | After every edit |
| `bun run smoke` | After a deployment: follows every short address and checks what answers |

The page links to short addresses only (`/astro`). The host forwards them, so a demo can move without a change to the page. The old addresses of the Astro demo, `/hu/` and `/en/`, are forwarded too. Pictures are files here, unlike in the template. Figures are never typed by hand.
