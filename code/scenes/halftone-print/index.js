// @ts-check
/**
 * halftone-print: the photograph turns into a four-colour print. Cyan, magenta, yellow and key screens sit at their
 * press angles; the change runs through as an organic dissolve after the poster hand-off. The dots get finer as the
 * picture rises through the viewport, and the pointer is a loupe that shows the photograph under the screen.
 * Four screens, four texture reads per pixel. Implements the SceneModule contract through engines/ogl/image-pass.js.
 */
import { mountImagePass, prelude } from '../../engines/ogl/image-pass.js';

const fragment = prelude + /* glsl */ `
uniform float uCell;
vec4 toCmyk(vec3 c) {
  float k = 1.0 - max(c.r, max(c.g, c.b));
  return vec4((1.0 - c - k) / max(1.0 - k, 1e-3), k);
}
// Coverage (0..1) of one screen at this pixel: the dot of the cell we're in, sized by that cell's ink.
float screen(vec2 px, float angle, float cell, int ch) {
  float s = sin(angle), co = cos(angle);
  mat2 rot = mat2(co, -s, s, co);
  vec2 p = rot * px;
  vec2 center = (floor(p / cell) + 0.5) * cell;
  vec2 sampleUv = (transpose(rot) * center) / uRes + 0.5;
  float ink = toCmyk(photo(sampleUv))[ch];
  float r = sqrt(ink) * cell * 0.62;
  float d = length(p - center);
  return 1.0 - smoothstep(r - 0.9, r + 0.9, d);
}
void main() {
  vec2 px = (vUv - 0.5) * uRes;                     // device px from the centre, so screens stay put on resize
  float cell = mix(15.0, 7.0, smoothstep(0.15, 0.85, uScroll)) * uDpr;
  float c = screen(px, radians(15.0), cell, 0);
  float m = screen(px, radians(75.0), cell, 1);
  float y = screen(px, radians(0.0), cell, 2);
  float k = screen(px, radians(45.0), cell, 3);
  vec3 print = vec3(0.965, 0.955, 0.925);           // a print is on white stock, whatever the page theme
  print *= mix(vec3(1.0), vec3(0.0, 0.64, 0.9), c);
  print *= mix(vec3(1.0), vec3(0.93, 0.05, 0.52), m);
  print *= mix(vec3(1.0), vec3(1.0, 0.9, 0.05), y);
  print *= mix(vec3(1.0), uInk * 0.9, k);

  // Organic dissolve from photograph to print, then the loupe.
  float n = fbm(aspectUv(vUv) * 3.0);
  float front = uProgress * 1.25 - 0.12;
  float mask = smoothstep(n - 0.04, n + 0.04, front);
  float d = distance(aspectUv(vUv), aspectUv(uPointer));
  float loupe = (1.0 - smoothstep(0.1, 0.16, d)) * uHover;
  float ring = (1.0 - smoothstep(0.0, 0.006, abs(d - 0.16))) * uHover;
  vec3 col = mix(photo(vUv), print, mask * (1.0 - loupe));
  col = mix(col, vec3(0.08), ring * 0.7);
  outColor = vec4(col, 1.0);
}`;

/** @type {import('../contract').SceneModule['mount']} */
export function mount(host, opts) {
  return mountImagePass(host, opts, { fragment, uniforms: { uCell: { value: 10 } }, entrance: 2.2, stillProgress: 1 });
}
