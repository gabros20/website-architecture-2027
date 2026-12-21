# Motion ledger

| Where | Mechanism | At rest |
| --- | --- | --- |
| First screen on every main route | Inline arrival gate, native leave transition, CSS `data-enter` and build-time `SplitWords`. Words fade up from 0.01 (invisible but painted, so LCP counts them on the first frame) as they rise | No entrance on history traversal, reduced motion or without JS |
| Section headings, ledgers and the closing invitation | `site-reveal` checks visibility after arrival and fires once | Visible in normal flow |
| Rung covers on the ladder index | CSS `view()` brings a drawn cover from 1.075 to 1 inside a clipped frame (`data-scroll-fx="print"`, images and SVG) | Natural crop without timeline support, motion or JS |
| Home hero | `site-scene` (fluted-glass), visible tier: its code waits until the poster has painted | Poster |
| Home stepping stones | `site-pin` over 400lvh walks the camera along six stones (stepping-stones, OGL, no assets); the step beside the canvas follows the walk. Draws only when progress or size changes | Poster and the six steps in flow; the pin collapses if WebGL 2 is missing |
| Home eighty pages | Each mark lands on a named view timeline (`--multiply`) in reading order | Every mark drawn |
| Home ladder questions | Answers fill a rung with a 0.2 s colour transition; questions not yet reached are muted, not transparent | Instant fill under reduced motion; a plain form without JS |
| Home ship rail | Cards travel sideways on a view timeline (`--rail`) with a dwell per card | Horizontal scroll in flow |
| Home checks marquee | `site-marquee`: an own CSS loop plus a view-timeline boost; a pause button (`aria-pressed`, remembered for the visit) stops both | First row still, button hidden |
| Home statement | Each word on its own view timeline, from 0.4 opacity (large text stays above 3:1) to full | Text fully visible |
| Home effect | `site-scene` (dither-develop), visible tier, with its scene meter | Poster |
| Benchmarks chair | `site-pin` drives one turn of the Ív chair over 300lvh (chair-turn). The OGL scene draws only when progress or size changes | Poster in flow; the pin collapses on error |
| Rung 2 (Vanilla + Astro) | `site-scene` (ink-reveal), interaction tier: a still or the pointer-led ink edge on request | Poster with a start button |
| Meters | `site-meter` writes text at most once a second while on screen; it never animates a number | Build values from `facts.json` |

Native scroll throughout. No choreography or second loop. Pins and meters subscribe only in view.
Playwright exercises movement and reduced motion at 390 and 1440 CSS pixels in `tests/e2e/motion.spec.ts`,
the stones in `path.spec.ts`, the chair in `turntable.spec.ts` and the meters in `meter.spec.ts`.
