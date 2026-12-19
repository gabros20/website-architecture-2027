// @ts-check
/**
 * fluted-glass: the hero photograph seen through a pane of reeded glass. The reeds grow in after the poster hand-off,
 * drift slowly, split light at their edges, and thicken as the hero scrolls away; the pointer is a clear lens with a
 * prismatic rim. One full-frame pass with three texture reads per pixel: the hero's cost scales with its pixel count.
 * Implements the SceneModule contract (scenes/contract.d.ts) through engines/ogl/image-pass.js.
 */
import { mountImagePass, prelude } from '../../engines/ogl/image-pass.js';

const fragment = prelude + /* glsl */ `
uniform float uReeds;
void main() {
  float exitK = smoothstep(0.0, 1.0, uExit);
  // The pointer lens: clear glass, slightly magnified, wider when the pointer moves fast.
  float d = distance(aspectUv(vUv), aspectUv(uPointer));
  float radius = 0.17 + uSpeed * 0.06;
  float lens = (1.0 - smoothstep(radius * 0.55, radius, d)) * uHover * uProgress;
  float rim = (1.0 - smoothstep(0.0, 0.035, abs(d - radius * 0.8))) * uHover * uProgress;
  float amt = uProgress * (0.45 + 0.75 * exitK) * (1.0 - lens);

  // Straight reeds that drift sideways on a slow swell; more of them as the hero leaves.
  float reeds = uReeds * (1.0 + exitK * 0.9) / max(0.6, uRes.y / uRes.x * 2.4);
  float sway = (sin(uTime * 0.21) * 0.6 + sin(vUv.y * 1.3 + uTime * 0.17) * 0.06) * amt;
  float c = fract(vUv.x * reeds + sway) * 2.0 - 1.0;   // -1..1 across one reed
  float body = sqrt(max(0.0, 1.0 - c * c));            // cylinder profile

  // Each reed shows a shifted, magnified slice; the scroll adds a slow zoom and drift.
  vec2 uv = (vUv - 0.5) * (1.0 - 0.07 * exitK) + 0.5 + vec2(0.0, 0.05 * exitK);
  uv = mix(uv, uPointer + (uv - uPointer) * 0.88, lens);
  // Each reed is a cylindrical lens: it shows a small, mirrored strip of what lies behind it.
  uv.x -= c * (0.75 / reeds) * amt;
  float split = (0.0006 + 0.0012 * abs(c)) * amt + rim * 0.004;
  vec3 col = vec3(photo(uv + vec2(split, 0.0)).r, photo(uv).g, photo(uv - vec2(split, 0.0)).b);

  // Glass shading: a dark seam between reeds and a soft highlight on each.
  float seam = smoothstep(0.0, 0.16, 1.0 - abs(c));
  float spec = exp(-pow((c + 0.38) * 5.5, 2.0));
  col *= mix(1.0, 0.86 + 0.14 * seam * body, amt);
  col += spec * 0.1 * amt;
  col += rim * 0.06;
  col += (hash(vUv * uRes + fract(uTime) * 61.0) - 0.5) * 0.04 * amt;
  outColor = vec4(col, 1.0);
}`;

/** @type {import('../contract').SceneModule['mount']} */
export function mount(host, opts) {
  return mountImagePass(host, opts, {
    fragment,
    uniforms: { uReeds: { value: 38 } },
    entrance: 1.8,
    stillProgress: 1,
  });
}
