---
title: Releases
updated: 2026-12-22
---

# Releases

**In short:** newest first. Each entry has what changed, the research behind it, and the numbers. `git checkout <template>@<version>` brings any of them back.

## 2026-12-22, second round

`0-html`, `1-vite`, `3-islands`, `4-app`, `5-fullstack` **1.0.1** and `2-astro` **1.0.0**

| What changed | Why | Before | After |
| --- | --- | --- | --- |
| Zod no longer generates code (D9) | full test run in Firefox | 12 failed tests | 0 of 160 |
| Page tests fail on anything the security policy blocks | Chromium kept the same problem quiet | not seen | seen on every push |
| The weight check counts Astro islands and imported scripts | `bun run measure` showed 0.1 KB | 0.1 KB | 59.4 KB of 75 |
| Independent steps of `2-astro` run together, fewer Lighthouse runs (D10) | S1, S2, own timing in [fast-checks](topics/fast-checks.md) | 473 s | 212 to 220 s, 300 s once with other work running |
| The backup waits for the tables | a restore test | empty backup | 9 of 9 rows restored |
| `2-astro` has its own `brand`, `ship`, `climb` and `astro` skills, `3-islands` has `astro` | every folder must work alone | 0 | 4 |

New research: S1 to S19, four topic pages and ten decisions, first version of this wiki.

### Numbers

Compressed with Brotli. Pipeline time is the full `ci` alone on an 11-core Mac, browser tests included.

| Template | Lines you own | Words for agents | Packages | Heaviest first load | Pipeline |
| --- | --- | --- | --- | --- | --- |
| `0-html` | 510 | 357 | 17 | whole page 6.4 KB | 1.2 s |
| `1-vite` | 524 | 418 | 65 | HTML 1.6, CSS 2.6, JS 1.0 KB | 5.6 s |
| `2-astro` | 7,246 | 2,173 | 562 | CSS 11.7, JS 8.3 KB | 212 s |
| `3-islands` | 651 | 487 | 393 | HTML 4.4, CSS 2.5, JS 59.4 KB | 8.4 s |
| `4-app` | 871 | 543 | 138 | HTML 0.2, CSS 2.4, JS 108.9 KB | 9.9 s |
| `5-fullstack` | 1,164 | 651 | 277 | HTML 2.0, CSS 2.5, JS 118.0 KB | 17.2 s |

"Lines you own" leaves out tests, tooling and generated files. `2-astro` is larger because it carries a finished demo site with WebGL scenes in two languages.

**Not tested yet:** the server setup behind a real domain with HTTPS, `harden.sh` on a real server, and the Cloudflare and Vercel builds of the new templates beyond building them.

## 2026-12-22, first round

`0-html`, `1-vite`, `3-islands`, `4-app`, `5-fullstack` **1.0.0**

The repository became a collection of six templates. New: one design system for all (S11, S12), Bun tooling (S1, S3, D2), three kinds of hosting (S8, S9), protection against harmful packages (S10, D7), and the full-stack stack (S5, S6, S7, D4).

## Before 2026-12-22

`2-astro` grew as this repository's only starter. That state is tagged `paperweight-astro-2026.12.22`, and the [spec](../docs/architecture-final.md) records its history.
