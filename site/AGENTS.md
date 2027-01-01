# AGENTS.md

The index of the collection: what the ten templates are, which one fits, and a way into each demo. Made with `bun run new single-html site --blank`, so everything in [its instructions](../templates/0-single-html/AGENTS.md) holds here. This file has only the differences.

| File | What is in it |
| --- | --- |
| `words/en.ts`, `words/hu.ts` | Every word on the page, one file per language, same keys. The Hungarian is written on its own ([voice](../docs/voice.md)) |
| `src/page.html` | The page itself, once: markup, styles, script, and `{{key}}` where a word goes. Edit styles only below `/* This page */`, never between `:start` and `:end` marks |
| `src/agent-service.html`, `words/service.en.ts`, `words/service.hu.ts` | The demo of `8-agent-service`, which has no pages of its own. Its tokens and kit come from `src/page.html`, its sections from `../shared/explain.css`, its recording from `../bench/agent-swarm/results.json` |
| `scripts/page.ts` | Writes the finished pages. Steps and colours come from `../templates.json`, figures from `demos.json` and `../bench/`, the blocks from `../shared/fullstack/blocks/`, what each brings along from `../docs/blocks.md`. The examples in "How do the pieces fit?" are `RECIPES` there, with their words under `fit.recipes`. A new block needs its sentence in both words files, and the script stops without it |
| `public/*.html`, `public/hu/*.html` | Generated, English at `/` and Hungarian at `/hu`. Do not edit |
| `scripts/demos.ts` | Builds and opens all ten demos, weighs their first page and takes the pictures in `public/shots/` |
| `package.json` → `config.hosting.redirects` | Where `/astro`, `/hu/astro` and the other short addresses lead. The only place with the addresses of the demos |

To add a language, add its words file and a line in `LANGUAGES` (`scripts/page.ts`, `tests/page.test.ts`) and `NAMES`, list its page in `config.hosting.inline`, and give it short addresses. The switch in the header shows one other language, so a third one needs a second link there. To remove one, take the same things out.

| Command | When |
| --- | --- |
| `bun run demos` | A demo changed. `bun run demos astro --built` does one, without building it again |
| `bun run generate` | After any edit of the page, the words, a figure or a redirect |
| `bun run check` | After every edit |
| `bun run smoke` | After a deployment: follows every short address and checks what answers |

The pages link to short addresses only (`/astro`, `/hu/astro`). The host forwards them, so a demo can move without a change to the page. Old addresses of the Astro demo (`/en/…` and the Hungarian sections `/hu/letra/…`, `/hu/munkak/…` and so on) are forwarded too. They are named one by one, because a `/hu/*` rule would also take `/hu/`, which is the Hungarian index. Pictures are files here, unlike in the template. Figures are never typed by hand.
