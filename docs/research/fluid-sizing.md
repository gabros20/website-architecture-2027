# Fluid sizing: test and assessment

How should the starter size type and spacing? It needs to:

- match a designer's fixed Figma frame;
- support Catalyst-style fixed sizing;
- keep working in older browsers;
- not cost render performance.

Measured on 18 December 2026 in Chromium 161, WebKit 27.2 and Firefox 162. The harness is in `templates/2-astro-vanilla/tests/bench/sizing/`; see [Rerun](#rerun).

## Short answer

**Keep one token pipeline and one set of components, and make sizing a per-project mode.** Components only ever read tokens (`font-size: var(--step-3)`). The token generator writes those tokens in one of three ways:

| Mode | For | What the tokens are |
| --- | --- | --- |
| `static` | App UI, Catalyst-style templates, cautious audiences | rem values that step at breakpoints. Nothing reads the window size |
| `range` (today's starter) | Content-led sites with no fixed design frame | Utopia `clamp(min rem, rem + vw, max rem)` between two window widths |
| `frame` (new) | A designer's fixed frame, for example 1680 wide | Proportional to the frame: pixel-exact at its width, layout scales exactly, type shrinks a little less and keeps part of its size in rem |

Speed did not separate these three; correctness and workflow did:

- **Speed is close.** Rendering a page costs the same in all three. Resizing the window costs within about 15% of each other, except `static`, which is cheapest. Scrolling costs nothing extra in any of them.
- **What decides between them** is fidelity to a design frame, the reader's font-size setting, zoom, and what an older browser does.
- **The fluid-design skill's model is not adopted as is.** Its proportions are right, and `frame` reproduces them. But it:
  - ignores the reader's default font size;
  - pays for a height axis on every element;
  - costs 45–60% more for animations that run on the main thread;
  - collapses entirely in a browser without `svh`.

  It should be refactored to this model, as the scroll-animation skill was.
- **Container queries stay for layout changes, used sparingly.** Container units are not used for page-wide sizing: they were the most expensive approach measured (details below).

## What was tested

One long marketing page, with:
- a hero and 40 sections;
- per section, 6 cards with a heading, a paragraph and a button;
- about 1,200 elements in total.

Every variant uses identical consumer CSS. Only the token definitions differ, so a difference in cost comes from the strategy alone. Design frames: desktop 1680×1050 and phone 390.

| Variant | Tokens |
| --- | --- |
| `static` | rem steps at 640, 1024 and 1280 (the Tailwind and Catalyst pattern) |
| `range` | The starter today: `clamp()` between 360 and 1680 |
| `range-cq` | `range`, plus 280 containers (every section and card) with `@container` grid changes |
| `range-reg` | `range`, with the tokens registered as `@property … <length>` |
| `frame` | The candidate (formulas under [Recommendation](#recommendation)) |
| `frame-reg` | `frame`, registered |
| `fluid` | The fluid-design skill's own generated CSS (2.1.1, plain CSS output), spent as `calc(N * var(--fluid-*))` |
| `cqi` | `frame`'s maths in container units, with every section as a container |

The checks:

- **Cost.** Each variant loads in an iframe whose size is the page's window. Every test forces style and layout synchronously and is timed over whole loops, with the page cross-origin isolated so the timers are precise. Each figure is the median of 5 trials after a warm-up.
- **Rendering.** Browsers report sizes in CSS px; the zoom figures multiply them by the zoom factor to get the size on screen.
- **Fallback.** A made-up unit or at-rule stands in for a feature an older engine lacks. CSS error handling is the same, so today's engines show what an old one does.

## 1. Browser support in 2027

Sources: web-features 3.51.0, and caniuse-lite 1.0.30001835 (data to 14 December 2026). "Global share without" is the share of tracked usage on browsers with no support. About 2.5% of traffic comes from browsers caniuse does not track.

| Feature | Baseline | Chrome | Firefox | Safari | Global share without |
| --- | --- | --- | --- | --- | --- |
| `clamp()`, `min()`, `max()` | Widely available since Jan 2023 | 79 | 75 | 13.1 | 0.35% |
| Container size queries and units | Widely available since Aug 2025 | 105 | 110 | 16 | 1.5% |
| `svh` / `lvh` / `dvh` | Widely available since Jun 2025 | 108 | 101 | 15.4 | 1.5% |
| Media query range syntax | Widely available since Sep 2025 | 104 | 102 | 16.4 | 1.5% |
| `@property` (registered custom properties) | Newly available since Jul 2024 (widely available from Jan 2027) | 85 | 128 | 16.4 | – |
| Style container queries | Newly available since May 2026 | 111 | 151 | 18 | – |

**Who makes up the 1.5%: devices that cannot update.**
- **iPhone 6s, 7 and first-generation SE** stop at iOS 15 (Safari 15): `svh` from 15.4, no container queries.
- **macOS Catalina** stops at [Safari 15.6.1](https://www.macrumors.com/2022/08/18/safari-security-update-macos-big-sur-catalina/): `svh`, no container queries.
- **macOS Big Sur** stops at 16.6.1 ([Safari 17 needs Monterey or later](https://developer.apple.com/documentation/safari-release-notes/safari-17-release-notes.md)): everything above except style queries.
- **Windows 7 and 8.1** stop at Chrome 109, and Firefox ESR 115 runs there too. They support everything above, except Firefox 115, which lacks `@property`.

`clamp()` itself works on every one of these.

**Verdict.** `clamp()` is safe for any client in 2027. Container queries and `svh` are safe if missing support degrades gracefully, which section 2 shows is a property of how the CSS is written, not of the feature. A client with an older audience should check its own analytics before launch. The 1.5% is a global average.

## 2. What an older browser does

The same three engines, with an unsupported unit or at-rule standing in for an older engine. The intended fallback is 48 px; 16 px means the text fell back to the inherited size.

| Case | Chromium | WebKit | Firefox |
| --- | --- | --- | --- |
| A. Value written directly, earlier declaration as fallback | 48 px | 48 px | 48 px |
| B. Same value through a token (custom property) | **16 px** | **16 px** | **16 px** |
| C. Token with a `var(--x, fallback)` | **16 px** | **16 px** | **16 px** |
| D. Token with a safe value first and the new one inside `@supports` | 48 px | 48 px | 48 px |
| E. fluid-design-style unit spent on padding, width and type | **padding 0, width auto, 16 px** | same | same |
| F. Grid change inside an unsupported `@container` | single column | single column | single column |
| G. Container unit written directly, with a fallback | 48 px | 48 px | 48 px |

The rule this gives:
- **Through a token, an earlier declaration and `var()` fallbacks do not help.** The browser accepts the custom property, then drops the size where the token is used, and it falls back to the inherited value or the property's initial value.
- **A token that uses a newer feature needs an `@supports` guard.**
- **`@container` and media rules degrade on their own.** The base styles (single column) stay in force.

This is why fluid-design's floor is a hard one. Below Safari 15.4, every size built on its unit collapses at once.

## 3. Render cost

Median milliseconds per step. A frame at 60 Hz has 16.7 ms.
- **First render:** full style and layout of the page.
- **Width:** a desktop window resize from 1024 to 1920.
- **Height:** a resize from 700 to 1200 tall at 1440 wide.
- **Phone:** a resize from 360 to 1016.
- **Animation:** sampling 480 main-thread animations (transforms and font sizes) whose keyframes use the tokens.

| Variant | First render (Chromium / WebKit / Firefox) | Width | Height | Phone | Animation |
| --- | --- | --- | --- | --- | --- |
| `static` | 5.6 / 28.3 / 10.3 | **3.0 / 22.4 / 5.8** | 0 / 0.1 / 0 | **3.5 / 23.3 / 6.3** | 5.1 / 21.6 / 8.8 |
| `range` | 5.7 / 27.7 / 10.3 | 5.6 / 27.1 / 9.3 | 0.6 / 1.5 / 1.1 | 6.7 / 28.6 / 10.7 | 6.5 / 21.6 / 9.5 |
| `range-reg` | 5.6 / 27.8 / 10.4 | 5.6 / 26.8 / 8.8 | 0.1 / 0.1 / 0.1 | 6.6 / 28.7 / 10.4 | 4.6 / 21.5 / 9.0 |
| `frame` | 5.4 / 27.6 / 10.4 | 6.4 / 28.2 / 10.2 | 0.6 / 1.5 / 1.0 | 4.9 / 26.0 / 8.7 | 5.9 / 21.3 / 9.3 |
| `frame-reg` | 5.6 / 27.5 / 10.3 | 6.3 / 28.4 / 10.2 | **0.1 / 0.1 / 0.1** | 4.5 / 25.1 / 7.8 | **4.5 / 21.4 / 8.9** |
| `fluid` | 5.7 / 28.7 / 11.9 | 5.3 / 26.9 / 10.0 | **3.3 / 13.7 / 6.5** | 5.9 / 26.8 / 10.1 | **9.4** / 21.7 / **13.5** |
| `range-cq` | 6.0 / 31.3 / **15.9** | 6.0 / **36.9** / 10.5 | 0.6 / 1.7 / 1.1 | 7.1 / **38.4** / 11.9 | 6.4 / 20.1 / 8.5 |
| `cqi` | **8.6 / 32.0 / 20.8** | **13.2 / 56.9 / 15.4** | 3.5 / 0.1 / 0.1 | **12.6 / 40.0 / 11.0** | 6.5 / 22.3 / 9.3 |

Two full runs agreed within about 5–10%. In Chromium the DevTools protocol separated the width-resize cost: style took 0.11 ms per step for `static` and 0.9–1.3 ms for the token variants, `cqi` 7.8 ms; layout took 2.9–5.8 ms for all of them. A 60-frame scroll with scroll-driven animations ran no layouts in any variant. Each frame had one small style pass (0.06–0.09 ms) whatever the sizing.

What the numbers say:

- **First render is the same for every sizing strategy without containers.** The token strategy does not slow page load.
- **Resizing costs more when sizes follow the window, and that is the price of being fluid.**
  - `static` is about 40% cheaper than the fluid variants in Chromium and Firefox, and 17% cheaper in WebKit.
  - `range`, `frame` and `fluid` are within about 15% of each other.
  - In WebKit, every variant takes 22–28 ms per step: that is text layout, not sizing.
  - Resizing is rare on desktop. On phones, orientation changes are the only resize.
- **Registering tokens as `<length>` is a free win.**
  - The viewport dependency then lives on `:root` only, so a height change no longer touches every element: 0.6–1.5 ms drops to 0.1 ms.
  - Main-thread animation sampling drops 25–30% in Chromium.
  - A browser without `@property` reads the tokens as unregistered, so nothing breaks.
- **fluid-design's unit has two measurable costs:**
  - **The height axis:** 13.7 ms per step in WebKit against 0.1 ms. It moves on desktop window resizes, not on iOS scrolling, because `svh` does not change while scrolling.
  - **The animation cost:** keyframes that use its nested `var()` chain cost 60% more in Chromium and 45% more in Firefox to sample than `frame`, and twice `frame-reg`'s cost in Chromium.
- **Container units are the most expensive tool tested.** Compared with `frame`:
  - resizing costs twice as much in Chromium and WebKit;
  - the first layout costs about 60% more in Chromium and twice as much in Firefox.
- **Container queries themselves cost little in Chromium.** 280 containers cost about 35% more per resize in WebKit and 55% more on first render in Firefox. The starter makes only about 10 containers per page (`.section` plus the header and hero), which is fine. Do not make every card a container by default.

## 4. Fidelity to the design frame

Each value is a percentage of the drawn size scaled by window width ÷ 1680 (100 means exactly proportional), given as h1 / body text / section padding. All three engines agree within 0.1%.

| Window | `static` | `range` | `frame` | `fluid` |
| --- | --- | --- | --- | --- |
| 1280×800 | 131 / 131 / 131 | 110 / 127 / 109 | 112 / 121 / **100** | 112 / 121 / **100** |
| **1420×888** | **118 / 118 / 118** | 106 / 116 / 106 | 107 / 112 / **100** | 107 / 112 / **100** |
| 1680×1050 (frame) | 100 / 100 / 100 | 100 / 100 / 100 | 100 / 100 / 100 | 100 / 100 / 100 |
| 1920×1200 | 88 / 88 / 88 | 88 / 88 / 88 | **100 / 100 / 100** | **100 / 100 / 100** |
| 2560×1600 | 66 / 66 / 66 | 66 / 66 / 66 | **100 / 100 / 100** | **100 / 100 / 100** |
| 1440×760 (short window) | 117 / 117 / 117 | 105 / 114 / 105 | 106 / 111 / 100 | 97 / 106 / **84** |

The 1680-frame-on-a-1420-screen case:

- **`static` renders everything 18% too big** for the composition.
- **`range` is close but not proportional:** its sizes follow a straight line between 360 and 1680, not a line through zero.
- **`frame` and `fluid` scale the layout exactly.** Type deliberately shrinks a little less (7% for headings, 12% for body text) so it stays readable. A damping of 1 would make type exactly proportional too.
- **Only `fluid` also fits the window's height.** In a short window it shrinks the whole composition (84%) so a section stays one screen tall. That suits a pinned scene or a hero, not a long page. In `frame`, height fitting is opt-in per section.

## 5. Zoom and the reader's font size

**Zoom.** The table gives the on-screen size of body / h1 text relative to 100% zoom, measured as a narrower viewport. fluid-design ships a head script that corrects zoom in Chromium and Safari. Emulated zoom cannot trigger it, so its column is fluid-design without the script.

| Window | Zoom | `static` | `range` | `frame` | `fluid` (no script) |
| --- | --- | --- | --- | --- | --- |
| 1440 | 125% | 1.25 / 1.09 | 1.22 / 1.09 | 1.18 / 1.10 | 1.18 / 1.10 |
| 1440 | 200% | 1.78 / 1.33 | 1.88 / 1.34 | **2.43 / 1.31** | 1.87 / 1.01 |
| 1920 | 125% | 1.25 / 1.25 | 1.23 / 1.18 | **1.06 / 1.04** | **1.06 / 1.04** |
| 1920 | 200% | 1.78 / 1.33 | 1.88 / 1.41 | 2.02 / 1.04 | 2.02 / 1.04 |

**Reader's default font size set to 20 px** (Chromium and Firefox; WebKit has no switch here), at 1440×900:

| | `static` | `range` | `frame` | `fluid` |
| --- | --- | --- | --- | --- |
| Body text / h1 | ×1.25 / ×1.25 | ×1.22 / ×1.09 | ×1.18 / ×1.10 | **×1.00 / ×1.00** |

- **fluid-design ignores the reader's font-size setting entirely,** because its sizes are px-based. `frame` keeps part of each text size in rem, so the setting and zoom still have most of their effect.
- **Sizes that follow the window cannot respond fully to zoom on a wide screen.** That holds for every approach that scales above the frame. At 125% on a 1920 window, both `frame` and `fluid` grow text only 6%. Two ways out:
  - let type stop growing at the frame width (zoom works, but on a big screen lines break differently from the design);
  - add the zoom script (Chromium and Safari only; Firefox cannot be detected).
- **At 200% every mode drops into the phone sizes** and body text reaches 1.8–2.4×. Headings reach 1.0–1.4× in every mode, `static` included, because phone headings are drawn smaller. That is a design choice to review against WCAG 1.4.4, not a property of fluid sizing.

## Recommendation

1. **Sizing becomes a mode of the token generator, not a component concern.**
   - `scripts/tokens.ts` gains `static`, `range` (today) and `frame`, chosen per project.
   - Components only read role tokens. The specimen page and the screenshots run in all three modes.
2. **`frame` mode formulas.** N is a size as drawn in the design frame, F the desktop frame width, P the phone frame width, and d how much of a size follows the window.
   - **Layout, desktop band (from 1024 wide):** `N/F × 100vw`. Exact at every width.
   - **Type, desktop band:** `max(N/F × 100vw, (1 − d)·N/16 rem + d·N/F × 100vw)`. d is 0.62 for display type and 0.33 for copy. Below the frame, type shrinks less than the layout; above it, everything scales together, so lines break as drawn.
   - **Phone band:** the same with P and d = 0.85 / 0.6, inside `clamp(0.82·N rem, …, 1.3·N rem)`.
   - **Inputs:** in the DTCG tokens, `$value` is the desktop size as drawn and `$extensions.fluid` holds the phone size and the role (display, copy or space). F and P are read off the design file. 1680 is only an example.
   - **Browser floor:** `clamp()`, `max()`, `vw` and `rem`, so Safari 13.1, Chrome 79 and Firefox 75, lower than fluid-design's Safari 15.4.
3. **Register size tokens as `<length>` (`inherits: true`) in every mode.** Only rem and vw tokens: a token in `em`, `%` or container units must stay unregistered, because a registered token is computed once on `:root`.
4. **Height fitting is opt-in per section.** A `--fit` unit (`min(100vw/F, 100svh/H)`) sits behind `@supports (height: 1svh)` and is used by sections that must be one screen tall, such as the hero and pinned scenes. It is never global.
5. **Container queries stay for layout changes, made only where a component queries.**
   - The base styles are the single-column layout, which is what an older browser gets.
   - Container units only for display type inside a component (as the hero and contact headings do now), never page-wide.
6. **Every token that uses a feature newer than `clamp()` has an `@supports` guard,** written by the generator, never by hand. `tokens.ts --check` fails on an unguarded one.
7. **Zoom:** above the frame, `frame` mode scales by default. A client that needs WCAG 1.4.4 on wide screens gets one of two options:
   - type that stops growing at the frame width (`aboveFrame: "hold"`);
   - the zoom script ported from fluid-design, multiplying the vw terms of the registered tokens.

**Choosing a mode at kickoff:**

| | Use |
| --- | --- |
| The designer drew a fixed frame and expects it matched | `frame` |
| A content site with no fixed frame (articles, docs) | `range` |
| App UI, dashboards, a Catalyst or Tailwind UI template, or an audience on old devices or large font settings | `static` |

## What this changes

- **Spec (`architecture-final.md`, Design system):**
  - "Fluid type and spacing use `clamp()` scales" becomes the three modes and the rules above;
  - Appendix A gains rows for `min()`/`max()`/`clamp()`, viewport unit variants and media range syntax;
  - a decision record (0009) holds the reasoning and these measurements.
- **Starter:**
  - `tokens.ts` gains the three modes, registration and the `@supports` check;
  - `DESIGN.md` gains the kickoff table;
  - the specimen page and screenshots run per mode;
  - `reset.css` swaps `min-block-size: 100dvh` on `body` for `svh` or `lvh`, because `dvh` re-lays-out while the mobile toolbar moves.
- **fluid-design skill (refactor, as with scroll-animation):**
  - vanilla CSS first, Tailwind as an output;
  - DTCG tokens as input;
  - the three modes;
  - a rem share in the type damping instead of px;
  - registered tokens instead of a `calc(N * var(--fluid))` chain;
  - height fitting per section;
  - generated `@supports` guards;
  - this harness as its three-engine performance, fidelity and fallback tests.

  It keeps its iOS Safari, image `sizes`, zoom-detection and verification knowledge, which is measured and still right.

## Outcome (18 December 2026)

The plan above put the modes into `scripts/tokens.ts`. They went into the fluid-design skill instead,
rebuilt as version 3 on this bench, and the starter uses it as its size generator:

- **One source.** The token files in `tokens/` hold every size. fluid-design 3.1 reads them directly:
  `$value` is the desktop size and `$extensions.fluid.phone` the phone size. It also accepted the
  starter's earlier `min` / `max` shape, which `fluid migrate --write` rewrote.
- **Split ownership.** `tokens.ts` writes colours, themes, contrast checks, fixed sizes and motion, and
  skips every token with `$extensions.fluid`. `fluid generate` writes those into
  `styles/fluid/fluid.css`, with the fallback layers, the `@property` registration and the
  `@supports` guards from recommendations 3 and 6.
- **Mode.** `range`, 360 to 1440: the computed sizes are the ones `tokens.ts` produced before, checked
  at seven widths, and the screenshot baselines are unchanged. `frame` is one config change away
  for a site with a drawn frame (open question 1).
- **Checks.** `fluid check` runs in `pnpm check`. It found two `lvh` values in the Rail's custom
  properties without a plain value first; they now sit behind `@supports (height: 1lvh)`.

## Open questions

1. **The real site:** is there a Figma frame, and at what size? That decides `frame` and its F.
2. **Above the frame:** scale (proportions exact, zoom needs the script) or stop type at the frame width (zoom works, lines break differently on big screens)?
3. ~~**The fluid-design skill:** refactor it in place as a breaking v3, or start a new skill and retire it?~~ Refactored in place as v3 (see Outcome).

## Limits of this test

- **The page is synthetic.** The pattern is realistic, but it has no images, web fonts or scripts. Absolute times are for this page on this machine (headless, Apple silicon). The comparisons between variants are the result, not the absolute figures.
- **Resizes ran in an iframe.** That is a true viewport for the page inside it, but a real window resize also repaints and composites, which is not timed here.
- **Zoom is emulated as a narrower viewport.** That is exactly what CSS sees, but it cannot trigger fluid-design's zoom script.
- **The reader's font size was set in Chromium and Firefox only.**
- **No real old browsers ran.** The fallback cases emulate them with unknown CSS, and the CSS error-handling rules make that equivalent.

## Rerun

From `templates/2-astro-vanilla/`:

```bash
pnpm bench:sizing          # writes out/, then prints every table above
```

The steps it runs:

```bash
node tests/bench/sizing/gen.mjs        # builds the 8 variants into tests/bench/sizing/out/
node tests/bench/sizing/measure.mjs 5  # render cost, three engines (several minutes)
node tests/bench/sizing/behaviour.mjs  # frame fidelity, zoom, reader font size
node tests/bench/sizing/fallback.mjs   # older-browser fallback
```

To use a Playwright whose WebKit and Firefox are installed elsewhere, set `PW=/path/to/playwright-core/index.mjs`.
