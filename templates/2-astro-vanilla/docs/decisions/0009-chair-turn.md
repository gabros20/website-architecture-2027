# 0009 · One textured mesh on the existing OGL adapter

**Decision.** Use OGL 1.0.11 on WebGL 2 for Forma’s Ív turntable. This is the simple-mesh case in the architecture ladder. A fixed camera sees one indexed draw, one sRGB sampler and a vertex rotation. Keep Three.js WebGLRenderer as the starting point for a scene that needs picking, animation graphs or real-time shadows.

The section nests the existing scene inside the existing pin. CSS does the sticking. The pin measures its own travel, updates the shared fraction on the GSAP ticker and emits an event only when it changes. The scene uses that value without a second loop or per-frame layout reads. It recovers the current pose on resume. The contract still owns proximity, idle scheduling, reduced motion, abort, visibility, exclusivity, presentation, DPR and context loss. Only the model requests depth, alpha and MSAA. The transparent poster comes from the same shader, camera and initial pose. Both layers share one rendered plaster and concrete plate and a soft floor shadow, so the set stays fixed when the canvas takes over.

## JavaScript cost

Measurements on 19 December 2026. Run `node sizes.mjs` in `bench/3d-scroll` after installing the locked projects. Vite 8.4.4 production ES module export probes, minified, Brotli q11. Probes expose just the candidate APIs. The actual scene budget measures the full static import closure in the starter build.

| Option | Brotli bytes | Consequence |
| --- | ---: | --- |
| Raw WebGL 2 | 0 vendor | Still needs buffer uploads, program and uniform binding, GL state, asset parsing, errors and resource lifetime. Potentially smallest in isolation. No separate raw implementation timed. |
| OGL renderer, geometry, mesh, program and texture | 11,679 | Shared with image passes. Direct typed-array views over the GLB and one program fit this model. |
| OGL with GLTFLoader | 17,513 | Adds 5,834 bytes. Supports graphs, animation and skins. Its stock path copies buffer views, creates a default program and resolves images separately from their load. |
| Three r187 WebGLRenderer, mesh, raw shader, scene and orthographic camera | 104,746 | A real graph and extensive material/render state support. |
| Same Three selection with GLTFLoader | 123,441 | Flexible asset support. Costs more parsing and initialization work to reach the same one-draw scene. |
| [model-viewer 4.4.0 distribution](https://unpkg.com/@google/model-viewer@4.4.0/dist/model-viewer.min.js) | 235,383 | 1,069,272 minified bytes before Brotli. Useful built-in controls and AR, but owns a shadow tree and renderer, conflicting with light DOM and duplicating lifecycle responsibilities. |

**Shipped** · `pnpm budget` measures 13.6 KiB for the current activated chair including the adapter and OGL. The scene cap is 25 KiB. This excludes the shared ticker, registry and assets. The [published benchmark](https://github.com/gabros20/website-architecture-2027/blob/main/docs/benchmarks/3d-scroll.md) includes those requests and measured script time for the original chair. Bundle sizes alone cannot predict CPU or GPU cost.

## Asset and decoder decision

The Forma room and catalogue photographs set the silhouette. Blender builds a single watertight bent plywood ribbon with a swept back, a waterfall front and a rear support that peels away under the seat. The walnut atlas follows the bend and carries the exposed layers along both edges. Keep Ív, Hungarian for “arc”, as Forma’s model name.

Keep a standard uncompressed GLB with one external JPEG. The generated mesh has 6,002 triangles and takes 152,052 bytes raw or 40,199 bytes at Brotli q11. The fixed reader understands one identity mesh, tightly packed float positions, normals and UVs, and unsigned 16-bit indices. An incompatible layout should fail back to the poster. Revisit the loader before adding other models. The source rounds to a binary grid with maximum positional rounding error of about 0.031 mm per axis. Production host compression of GLB needs checking at deployment.

The following comparisons measured the original 9,176-triangle chair and its 234,972-byte GLB (61,098 bytes at Brotli q11). The published benchmark describes that asset.

- **Draco** costs 48,729 bytes for the Three glTF decoder WASM plus 9,994 for its wrapper after Brotli. It would have to compress the entire model below 2,375 bytes just to break even, before worker, decode or integration overhead.
- **Meshopt** is a genuine alternative. Encoding the same four streams with meshoptimizer 1.1.1 gives 41,821 bytes after Brotli, excluding glTF metadata. The decoder module adds 6,928 bytes. The potential saving is under 12.1 KiB on this encoding. We accept that cost to keep an abortable, zero-copy reader with no WASM compilation, extra decode buffers, CSP exception or decoder dependency. Re-evaluate for multiple assets or larger geometry. Other quantization and reordering strategies were not tested.
- **KTX2/Basis** could lower GPU residency. The original 640 × 480 JPEG was 44,416 bytes, about 1.56 MiB as RGBA8 with mips. The Basis transcoder alone costs 203,605 bytes of WASM and 13,699 bytes of JS after Brotli. The current atlas uses the same dimensions and carries walnut face grain and ply edges. Broad analytic highlights give the veneer a satin finish.

The decoder probes use Three r187’s distributed files with no additional minification. No decoder timings were inferred from those byte counts. The GLB and texture fetch together, bitmap decode is asynchronous, parallel shader warm-up is used where available, and upload and first draw are split across frames. No claim is made that every activation stays under 50 ms on a phone.
