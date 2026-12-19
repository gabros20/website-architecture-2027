# Ív / chair-turn

The furniture study follows the studio paragraph on both home pages. A curved walnut crest rides on fifteen spindles around a low wool pad. The crest, spindles, piped cushion, rim, legs, UVs and seeded grain/weave are original procedural work. There are no downloaded textures. See [ADR 0009](../../docs/decisions/0009-chair-turn.md).

## Rebuild

From the repository root with Blender 5.2.2, Node 24 and the [benchmark dependencies](../../../bench/3d-scroll/README.md) installed, run

```sh
blender -b --factory-startup --python-exit-code 1 -P code/scripts/chair.py
CHAIR_BENCH=1 pnpm --dir code build
(cd bench/3d-scroll && node poster.mjs)
pnpm --dir code build
```

The Python source is the master. It creates a single Blender mesh in metres and exports the glTF with a separate JPEG. The packer aligns the GLB and rounds floats to 1/16384 for HTTP compression. Keep the GLB and its relative JPEG together. The poster script captures the first indexed WebGL draw with transparency, before compositing, at 1200². The final build copies that WebP into the site and excludes the lab route.

| Asset | Bytes |
| --- | ---: |
| iv.glb · 9,176 triangles, 5,582 vertices | 234,972 (61,098 Brotli) |
| walnut.jpg · 640 × 480 sRGB atlas | 44,416 |
| poster.webp · 1200 × 1200 | 69,042 |

The activated scene including OGL is 14.0 KiB Brotli q11 against a new 25 KiB cap. The registry and shared GSAP ticker are separate. See the [benchmark](../../../docs/benchmarks/3d-scroll.md) for all requests.

## Behaviour

`site-pin` measures its 300lvh box minus the 100lvh stage and emits progress changes on the shared ticker. The scene reads that same inline fraction, with no second scroll listener, layout measurement per frame, damping or autoplay. The short-edge orthographic view matches the square poster. Only changes in pose or size draw. The atlas is sampled in linear light with a directional key, rim, broad ambient fill and an analytic approximation to seat contact. The floor shadow is a CSS gradient. This is a material study with a simplified lighting model.

Reduced motion, disabled JavaScript, failed loads and unavailable WebGL keep the poster. Test both directions of travel and live preference changes. Before a release, repeat the device checks in the architecture spec, including the two-minute heat and memory pass.
