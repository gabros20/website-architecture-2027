# stepping-stones

The complexity ladder as six stones rising left to right, for the `path` section ([IA, H8](https://github.com/gabros20/website-architecture-2027/blob/main/docs/dogfood/IA.md)). Each stone carries a vermilion block as tall as the framework JavaScript a visitor downloads by default at that step (0, 0, 0, 58, 58, 114 KB). An open, hatched top means "at least". A ring marks the stone this site stands on. Scroll walks the camera from an overview to each stone in turn.

- Engine: OGL (`engines/ogl`), WebGL 2, depth and MSAA on, like the chair.
- Assets: none. The geometry is built on mount: rounded slabs and blocks, a ring and a ground plane, merged into one mesh of about 7,000 triangles. A frame is one draw call.
- Data: read from the nearest `[data-values]` ancestor, which `src/components/sections/Path.astro` writes from the steps: `data-values` (KB per stone), `data-open` (hatched tops), `data-here` (the ringed stone). Up to eight stones.
- Colours: `--color-surface` for the slabs, `--color-mark` for the blocks, `--color-text` for the ring. The ground and the clear colour are the first opaque background behind the stage, so the canvas meets the page without an edge and themes still work.
- Motion: no loop of its own. It listens to `site-pin:progress` on its pin while playing and reads the inline `--p`. It draws only when progress or size changes. Stop 0 is the overview, stop `i + 1` is stone `i`, eased between stops. Wide stages shift the subject right of the step list with a lens shift; narrow ones lift it above the step card.
- Reduced motion, no JavaScript, no WebGL 2 or a failed load: the poster and the steps as an ordered list in normal flow. The pin collapses.
- `stats()` reports frames drawn, for the scene meter (`elements/site-meter.js`).

## Weight

Measured with `pnpm build && pnpm budget` on 1 January 2027: **15.4 KiB** Brotli q11 after activation, including OGL in the one chunk all scenes share, against a 25 KiB cap in `budgets.json`. Zero asset bytes. The poster, `public/stones/poster.webp`, is 1600 × 900 and about 11 KB.

## Poster

The poster is the scene's own first draw at progress 0, not a generated image. To recapture it after changing the scene, run from `templates/2-astro-vanilla/`:

```sh
PUBLIC_PREVIEW=1 pnpm build
node scripts/stones-poster.mjs
pnpm build
```

The script opens `/_specimen/` at 1600 × 900 in SwiftShader Chromium (`CHAIR_CHROMIUM` picks another executable), captures the first indexed draw of `stepping-stones`, writes the WebP and checks it against the draw: a mean absolute RGB difference under 1.5/255 and at most 40,000 bytes. The last capture measured 0.72/255.
