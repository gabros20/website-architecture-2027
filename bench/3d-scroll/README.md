# Ív / production comparison

From the repository root, use Node 24 and pnpm 10.32.1. Install once with the pinned lockfiles.

```sh
pnpm --dir code install --frozen-lockfile
pnpm --dir bench/3d-scroll install --frozen-lockfile
pnpm --dir bench/3d-scroll/next install --frozen-lockfile
pnpm --dir bench/3d-scroll exec playwright install chromium
```

Run the whole comparison with one command.

```sh
pnpm --dir bench/3d-scroll bench
```

Close other heavy workloads. Allow several minutes. This rebuilds both sites, runs 20 Lighthouse audits followed by 20 Playwright loads and scrolls, rewrites the three JSON files in `results/`, then regenerates both reports in `docs/benchmarks/`. To exercise a single round without replacing results use `pnpm --dir bench/3d-scroll bench --smoke`. To regenerate the reports alone use `pnpm --dir bench/3d-scroll report`.

The isolated starter route at `/bench/chair/` is generated only for `CHAIR_BENCH=1`. A regular `pnpm --dir code build` restores the standard distribution. The bench serves that HTML and the Next root at `/` on two ephemeral loopback ports using the same server. It compresses text and GLB once before testing. There is no dev server, external font, remote decoder, public upload or proxy. The scripts close their own temporary browser profile and servers.

## Controls

- The starter uses its real section, pin, scene, registry and ticker. Next App Router statically exports a Server Component with the same copy and poster and a small client boundary. The build stages starter sources under ignored paths in `next/`. Both produce the same content structure. Framework scripts, data attributes, bundler inlining and R3F’s canvas wrapper differ. The canvas is deferred in both until the section is near and the browser has idle time.
- The [Next static export](https://nextjs.org/docs/app/guides/static-exports) avoids server latency but gives up streaming. A [dynamic client import](https://nextjs.org/docs/app/guides/lazy-loading) loads [drei useGLTF](https://drei.docs.pmnd.rs/loaders/gltf-use-gltf) with optional decoders disabled. [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) maps the native document range directly to a uniform and [R3F invalidate](https://r3f.docs.pmnd.rs/advanced/scaling-performance) requests a frame. This avoids React updates per frame or a nested scroller. CSS owns pinning. Both use a two-frame reveal and 320 ms fade.
- The shared GLSL rotates the mesh from 1.14 radians through one turn. Both renderers take the same short-edge orthographic view with depth, MSAA, sRGB and capped DPR. Run `cd bench/3d-scroll && node parity.mjs` after the benchmark build to compare three positions at both sizes. It saves PNGs in ignored `.cache/` and checks mean absolute channel error below 1/255.
- See [method and results](../../docs/benchmarks/3d-scroll.md) for units, aggregation, environment and limits. `environment.json` holds the settings, `lighthouse.json` the individual audit values, warnings and request paths, and `playwright.json` the per-request byte counts, timing marks, before/after CDP counters, rAF timestamps, indexed draws and long tasks. No full DevTools trace or Lighthouse HTML is needed. A smoke run does not contribute to any median.
- For the original Blender source, regeneration and poster capture see the [scene notes](../../templates/2-astro-vanilla/scenes/chair-turn/README.md). These files are local test fixtures for a single study. A different model can require a different loader and shader.
