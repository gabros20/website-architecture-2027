# Motion ledger

| Where | Mechanism | At rest |
| --- | --- | --- |
| First screen on every main route | Inline arrival gate, native leave transition, CSS `data-enter` and build-time `SplitWords` | No entrance on history traversal, reduced motion or without JS |
| Section headings, studio notes and contact invitation | `site-reveal` checks visibility after arrival and fires once | Visible in normal flow |
| Work covers and case details | CSS `view()` brings a print from 1.075 to 1 inside a clipped frame | Natural crop without timeline support, motion or JS |
| Home studio photograph | `site-pin` measures element height minus stage height. Sticky holds a 100lvh frame while CSS opens its inset over 85lvh | Full photo in flow |
| Home Ív chair | `site-pin` drives one turn over 200lvh. The OGL scene draws only when progress or size changes | Poster in flow |
| Home marquees | `site-marquee`: an own CSS loop plus a view-timeline boost; a pause button (`aria-pressed`, remembered for the visit) stops both | First row still, button hidden |
| Home statement | Each word on its own view timeline, from 0.4 opacity (large text stays above 3:1) to full | Text fully visible |
| Home artwork and Forma detail | Existing `site-scene`, visible and interaction tiers respectively, OGL with the shared ticker and a pause button | Poster on Home, a still on request on Forma |

Native scroll throughout. No choreography or second loop. The pin subscribes only in view.
Playwright exercises movement and reduced motion at 390 and 1440 CSS pixels in `tests/e2e/motion.spec.ts`.
