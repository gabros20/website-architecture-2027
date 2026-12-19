# Ív · scroll-driven 3D

[Static report](3d-scroll.html) · [Run instructions](../../bench/3d-scroll/README.md) · [Raw JSON](../../bench/3d-scroll/results/)

The first model draw took 148 ms with Astro and 802 ms with Next. The complete page transferred 43.9 KiB of JavaScript with OGL and 367.5 KiB with React Three Fiber. Next made 14 requests to Astro’s 16. Both reached first contentful paint at 751 ms on mobile. Mobile LCP was 1,635 ms for Astro and 1,726 ms for Next. The spread between fastest and slowest runs was 374.7 ms for Astro and 0.5 ms for Next. The poster can paint well before the model is ready.

## Lighthouse

Medians (min–max), n = 5 per stack and preset. Times in ms. CLS is unitless.

| Preset | Stack | Score | LCP | TBT | CLS | Speed Index | FCP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| mobile | Astro + OGL | 100 (99–100) | 1,635 (1,576–1,951) | 0.0 (0.0–58.0) | 0.000 (0.000–0.000) | 751 (751–906) | 751 (751–906) |
| mobile | Next + R3F | 100 (100–100) | 1,726 (1,726–1,726) | 36.5 (14.5–45.0) | 0.000 (0.000–0.000) | 1,191 (1,026–1,223) | 751 (751–751) |
| desktop | Astro + OGL | 100 (100–100) | 381 (380–421) | 0.0 (0.0–0.0) | 0.000 (0.000–0.000) | 201 (201–246) | 201 (201–246) |
| desktop | Next + R3F | 100 (100–100) | 401 (401–402) | 0.0 (0.0–0.0) | 0.000 (0.000–0.000) | 428 (323–434) | 201 (201–202) |

## Loading

Median requests / transferred KiB / decoded KiB, n = 10 per stack. First draw in ms, median (min–max) · Astro + OGL 148 (140–172) and Next + R3F 802 (769–832).

| Resource | Astro + OGL | Next + R3F |
| --- | --- | --- |
| JS | 10 / 43.9 / 131.3 | 8 / 367.5 / 1,540.6 |
| HTML | 1 / 2.7 / 7.2 | 1 / 2.0 / 6.6 |
| CSS | 1 / 3.0 / 16.1 | 1 / 3.8 / 20.9 |
| GLB | 1 / 59.9 / 229.5 | 1 / 59.9 / 229.5 |
| Texture | 1 / 43.6 / 43.4 | 1 / 43.6 / 43.4 |
| Poster | 1 / 67.6 / 67.4 | 1 / 67.6 / 67.4 |
| Font | 1 / 47.4 / 47.2 | 1 / 47.4 / 47.2 |
| Total | 16 / 268.0 / 542.1 | 14 / 591.9 / 1,955.6 |

## Scroll

Both stacks held a p95 frame interval of 16.7 ms at native speed and at 4× CPU slowdown. We detected no missed 60 Hz refresh slots across 20 scrolls. At 4×, the browser spent 83.7 ms running scripts on Astro and 112.7 ms on Next during the five-second scroll. Medians, n = 5 per cell.

| Metric | Astro · 1× | Next · 1× | Astro · 4× | Next · 4× |
| --- | --- | --- | --- | --- |
| p50 · ms | 16.7 | 16.7 | 16.7 | 16.7 |
| p95 · ms | 16.7 | 16.7 | 16.7 | 16.7 |
| p99 · ms | 16.8 | 16.8 | 16.8 | 16.8 |
| Missed slots | 0 | 0 | 0 | 0 |
| Frames >50 ms | 0 | 0 | 0 | 0 |
| Long tasks | 0 | 0 | 0 | 0 |
| Model draws | 300 | 300 | 300 | 300 |
| Script · ms | 80.2 | 93.8 | 83.7 | 112.7 |
| Heap · MiB | 4.0 | 9.0 | 4.0 | 8.9 |

## Method

Apple M3 Pro · 11 logical cores · 18.0 GiB · macOS 27.2.1 arm64 · Chromium 160.0.8195.19 headless · ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version) · Node v24.16.0. Astro 7.5.2 and OGL 1.0.11 versus Next.js 16.5.3, React 19.3.1, Three.js 0.187.0, Fiber 9.8.2 and drei 10.7.9. Both use GSAP 3.15.1.

One English section at the top of an otherwise empty page. The same Inter file, CSS sources, copy, poster, 9,176 triangles, JPEG atlas, GLSL, antialiasing and DPR caps (1.5 below 768 px, 2 elsewhere). Native sticky over two viewport heights drives one revolution. Astro uses site-pin and its shared ticker. Next uses ScrollTrigger with a demand-driven Canvas and useGLTF.

Production builds from the same HTTP/1.1 loopback server on separate ports. Brotli quality 11 for text and GLB, images and fonts as stored. Static export removes Next server latency and also excludes streaming and server-side optimisations. Alternating order, cold HTTP caches, one browser process. OS and driver caches can stay warm.

Lighthouse 13.9.1 performance presets, 5 runs per stack and preset, simulated throttling. Mobile uses 412 × 823, 150 ms RTT and 4× CPU. Desktop uses 1350 × 940, 40 ms RTT and 1× CPU. Separate native-speed Playwright loads (n = 10 per stack) time navigation to the first submitted model draw, before presentation and fade. CDP transfer includes response headers. Resource Timing decoded bytes exclude headers and retain image and font encoding. Inline CSS and scripts count as HTML. The automatic empty favicon response is excluded.

Playwright 1.66.0, 1280 × 800 at DPR 1. Each load precedes one 5 s linear, rAF-driven 1,600 px scroll, n = 5 per stack and rate. CDP slowdown starts after loading. Per-run nearest-rank rAF percentiles, then medians. Missed slots estimate skipped 60 Hz beats by rounding intervals. Draws count indexed WebGL submissions. Long frames exceed 50 ms. Long tasks come from PerformanceObserver. ScriptDuration is a CDP delta including the driver. Heap is JSHeapUsedSize at the end, without forced collection.

This compares two implementations. Both presets use the same desktop GPU. Five observations describe this run and cannot establish how stable either stack is in the field. The fixed mesh reader favours Astro. Dynamic imports and Suspense can delay Next’s first draw, while the shared shader avoids the cost of a default PBR material. An rAF driver can slow with the page. One textured mesh and a full-screen MSAA canvas test first-load cost and scroll scheduling. They do not stress this GPU like complex scenes with multiple passes. Small differences near one 60 Hz refresh are within measurement noise. No real phones, touch latency, field data, CDN, physical network, GPU timings, power or thermal measurements.
