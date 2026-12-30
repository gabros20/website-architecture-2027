# AGENTS.md

One page in one file: `public/index.html`. It loads nothing else, works from disk, from any host and as a Claude Artifact.

## This is a start, and it is yours

This project began as a copy of a template. What is here is tested and works together, and nothing outside changes it any more. Change it, add to it, delete what you don't need.

- **Build on what is here.** Before you write something new, look for the piece that already does half of it. `README.md` says where the template stops and how to go on.
- **Do it the way its neighbour does.** The same folders, file names and tests, so the next person or agent finds it.
- **A test here is a promise.** When the promise has to change, change the test first and say why in the commit.
- **Write down what you learn** about this product in this file. A rule that matters becomes a test.

## Edit it without reading all of it

The first 250 lines are generated tokens and the CSS kit. Skip them:

```bash
sed -n '/\* This page/,$p' public/index.html
```

| Part of the file | What to do there |
| --- | --- |
| `This page` (CSS) | Layout for this page only. Use tokens: `var(--space-4)`, `var(--color-accent)` |
| `<main>` | Headings, copy, empty containers with an `id`. `data-t="key"` marks a text, `data-t-label` a screen reader label. The page explains this template and shows an invitation editor: both are sample content |
| `<script id="start">` | The first state, as JSON. "Save it as a file" writes the visitor's state here |
| `Data` | Plain arrays. Edit these first |
| `Words` | `WORDS`: one object per language, the same keys in each, sample invitation included |
| `Language` | `?lang=hu`, then the remembered choice, then English. `translate()` fills the marked elements |
| `Engines` | `html` (escapes values), `store` (saved state, in step with other tabs), `draw` (changes only what differs, so a field keeps its cursor), `toLink` and `fromLink` (state inside an address), `random`. Delete what you don't use |
| `clean()` | Lets only known fields and values into the state. Everything from a link or from storage goes through it |
| `render()` | Draws everything from the state, after every change. Give each item of a list a `data-key`. `renderOnce()` fills the parts that never change |
| `actions` | One function per `data-do="…"` button. In a blank project also for forms, and a field with `data-set="name"` writes into the state. Keep a number as the text that was typed, and calculate with `Number()` |

Ready-made classes: `page section stack cluster between grid scroll card field input button (main, quiet) badge notice table empty figure muted small bar`. See `kit.css`.

## Languages

English and Hungarian live in this one file, at one address, so there is no `hreflang` and search engines see only the English text.

- Change a text in `WORDS` for every language. English text written in the HTML must equal `WORDS.en` (a test checks it).
- `bench/single-html` in the template collection cuts `const WORDS = {` … `};` out of the page for its React twin, so keep those two lines as they are.
- Add a language: add one object to `WORDS` with the same keys, its own `name` and `locale`. The header link cycles through them.
- Remove a language: delete its object. With English only, also delete the `#lang` link.

## Rules

1. Everything stays in the file: images as inline SVG or `data:` URLs, no `fetch`, no other files. The test fails otherwise.
2. Print values with `html`. Never build markup from plain strings.
3. No `alert`, `confirm` or `prompt`. Show messages on the page.
4. Works at 320 px, in light and dark, with the keyboard, with reduced motion.
5. Never edit between `tokens:start` and `kit:end`. Change `DESIGN.md` or `kit.css`, then `bun run generate`.
6. After editing a script run `bun run hosting`: the security policy allows scripts by their hash.

## Commands

| | |
| --- | --- |
| `bun run dev` | Opens the page and reloads on save |
| `bun run check` | After every edit. Generated parts, types, and the page in a real browser, about 1 second |
| `bun run ci` | The same. Runs by itself when you push `main` (`.githooks/pre-push`), and nowhere else: GitHub tests nothing |
| `bun run generate` | Writes tokens, kit and hosting files |

Write the test first: add the behaviour to `tests/page.test.ts`, see it fail, make it pass.

**Artifact:** publish `public/index.html` as it is.
**Skills:** `brand`, `ship`, `climb` in `.agents/skills/`.
**Outgrown?** Two pages that share parts, an npm package, or TypeScript: use `climb`.
