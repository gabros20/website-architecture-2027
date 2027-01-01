# Ív / chair-turn

The test object on both Benchmarks pages: the same scroll-turned chair was built again with Next.js and React Three Fiber for the comparison there. The Ív chair takes its shape from the room and catalogue photographs. The continuous shell sweeps from the back into the seat and front runner, and the rear runner peels away beneath the seat. The seeded walnut atlas follows the curve and shows the laminated edge. See [ADR 0009](../../docs/decisions/0009-chair-turn.md).

## Rebuild

From `templates/2-astro-vanilla/` with Blender 5.2.2, Node 24 and the starter dependencies, run

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/chair.py
CHAIR_BENCH=1 pnpm build
node scripts/chair-poster.mjs
pnpm build
```

The Python source creates a single Blender mesh in metres and exports the glTF with a separate JPEG. The packer aligns the GLB and rounds floats to 1/16384 for HTTP compression. Blender also renders the plaster wall and concrete desk with daylight from the left. Keep the GLB and its relative JPEG together.

Set `CHAIR_CHROMIUM` to an installed Chromium or Chrome executable to use it for the capture. The poster script captures the first indexed WebGL draw at zero progress at 1200 × 1200 with transparency. It checks the WebP against that draw on the studio plate with a mean absolute RGB error limit of 1/255. The measured error is 0.444/255. The final build includes the poster and omits the capture route.

| Asset | Bytes |
| --- | ---: |
| iv.glb · 6,002 triangles, 3,586 vertices | 152,052 (40,199 Brotli) |
| walnut.jpg · 640 × 480 sRGB atlas | 35,687 |
| poster.webp · 1200 × 1200 | 35,992 |
| studio.webp · 1024 × 752 shared backdrop | 4,434 |

The activated scene including OGL is 13.6 KiB Brotli q11 against a 25 KiB cap. The registry and shared GSAP ticker are separate. The [published benchmark](https://github.com/gabros20/website-architecture-2027/blob/main/docs/benchmarks/3d-scroll.md) measured the original chair.

## Behaviour

`site-pin` measures its 300lvh box minus the 100lvh stage and emits progress changes on the shared ticker. The scene reads that same inline fraction, with no second scroll listener, layout measurement per frame, damping or autoplay. The short-edge orthographic view matches the square poster. Only changes in pose or size draw. The shader samples the atlas in linear light and lights it with a broad left key, fill and a satin highlight. The studio plate and soft CSS shadow sit under both the poster and canvas.

Reduced motion, disabled JavaScript, failed loads and unavailable WebGL keep the poster. Test both directions of travel and live preference changes. Before a release, repeat the device checks in the architecture spec, including the two-minute heat and memory pass.
