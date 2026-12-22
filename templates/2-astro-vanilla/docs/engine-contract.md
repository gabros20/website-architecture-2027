# Scene and engine contract

Types: `scenes/contract.d.ts`. Element: `elements/site-scene.js`.

## Who does what

| | Owns |
| --- | --- |
| `site-scene` (element) | When to load (tier), WebGL 2 check, the canvas, abort on removal, pause off-screen / hidden tab / pagehide, resume from the back-forward cache, one heavy scene at a time, DPR cap (2, or 1.5 under 768 px), resize, reduced-motion changes, poster fallback and retry |
| Scene (`scenes/<id>/index.js`) | What is drawn: assets, shaders, the frame, the still frame |
| Engine adapter (`engines/<name>/`) | The vendor library: renderer creation, context loss, disposal of GPU resources |

## Picture first

On the `visible` tier, `site-scene` asks for idle time and imports the scene only after its poster has loaded (or
failed) and two animation frames have passed (`posterPainted` in `elements/site-scene.js`). The poster is often the
page's largest paint, and Lighthouse's simulated LCP counts every request started before it, so scene code must
not start first. A scene never preloads its own code or assets from the page; the poster is the only thing the HTML
asks for. On the `interaction` tier the press is the signal, so nothing waits.

## `mount(host, options) → Promise<SceneInstance>`

- `options`: `canvas`, `assets` (resolved URLs by name), `ticker` (the shared GSAP ticker; `add` returns an
  unsubscribe), `signal` (aborted when the element is removed), `reducedMotion`, `maxDpr`.
- Check `signal.aborted` after every `await`; if aborted, free what you created and return.
- Resolve only after the first valid frame is drawn. The element then waits two animation frames, so that frame
  has been presented, and only then fades the canvas in over the poster: drawn is not shown, and a canvas faded in
  before the compositor has its frame flashes empty.
- Spread activation over frames; no single frame may run over 50 ms (a long animation frame on the first screen
  shows as a flash or a stall). Decode images off the main thread with `createImageBitmap` (from the poster's URL,
  so it comes from the HTTP cache), compile with `KHR_parallel_shader_compile` where it exists, upload the texture in
  a frame of its own, and build mipmaps only for a texture drawn smaller than it is. `engines/ogl/image-pass.js`
  does all of this for image scenes.
- Crop like the poster: `object-fit: cover` anchored at the poster's focal point. `objectFocus(poster)` in
  `engines/ogl/index.js` reads it from the poster's computed `object-position` (styles/focus.css), and the image
  pass hands it to every fragment as `uFocus`; `tests/boundary/focus.spec.ts` compares canvas and poster pixels.
- Start the scene's own motion after the canvas has faded in, from the state the poster shows, so nothing jumps
  during the cross-fade.
- Throw on failure; the element shows the poster and, for `interaction` scenes, a retry button.

## `SceneInstance`

| Method | Rule |
| --- | --- |
| `play()` / `pause()` | Subscribe to / unsubscribe from the ticker. Idempotent. Never run a private `requestAnimationFrame` loop. |
| `resize(w, h, dpr)` | CSS pixels and the capped DPR. |
| `setReducedMotion(reduced)` | Live change: stop motion and show the still frame, or resume. |
| `renderStill()` | Optional. One frame that stands for the whole scene. |
| `tune(settings)` | Optional. Settings a page changes while the scene runs: `detail` (1 is the scene's own size, 2 twice as fine) and `repeat` (draws per frame, only to add load). A paused scene redraws once. `elements/site-lab.js` uses it. Image scenes get it from `engines/ogl/image-pass.js`. |
| `stats()` | Optional. `{ draws }`: frames drawn since mount, for a scene that draws only when something changes. The scene meter (`elements/site-meter.js`) prints it. Set `"stats": true` in `scene.json` so the meter labels the row "Frames drawn". |
| `dispose()` | Idempotent. Free GPU memory, listeners, workers, timers; lose the context. |

## `scene.json`

`engine`, `assets` (name → media id), `poster` (media id), `reducedMotion` (`still` | `poster`), `weight`
(`heavy` | `light`). The README records the intent, the activated weight from `pnpm budget`, and the cap set in
`budgets.json`.

## Tests that hold scenes to this

Blocked scene request, no WebGL 2, JavaScript off, reduced motion on load and while running, off-screen pause,
ten remounts with one canvas and a constant listener count, back and forth ten times, CSP after activation,
asset isolation, and `tests/boundary/standalone.html` mounting the scene with no build.

## Scroll-only models

A manifest may also provide `files`, a map of ready-to-serve, same-origin URLs for generated model assets. `Scene.astro` merges them into the resolved assets and a null poster uses the HTML slot. The chair's poster is transparent and uses contain sizing, so its wrapper fades out as the canvas fades in. Reduced motion restores the poster.

A scene inside a pin can subscribe to `site-pin:progress` on its nearest pin during play and unsubscribe on pause. The pin emits after writing `--p` on its stage, from the shared ticker. Read the inline value on resume as well as on change. No second clock is needed.
