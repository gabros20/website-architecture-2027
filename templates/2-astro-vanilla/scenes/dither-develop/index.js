// @ts-check
/**
 * dither-develop: the photograph as a three-tone ordered dither (ink, accent, paper) that develops back into the
 * photograph from the top as it rises through the viewport, along a noisy front. The pointer develops a patch
 * around itself. One texture read and an 8×8 Bayer threshold per pixel: the cheapest of the image scenes.
 * Implements the SceneModule contract through engines/ogl/image-pass.js.
 */
import { mountImagePass, prelude } from '../../engines/ogl/image-pass.js';

const fragment = prelude + /* glsl */ `
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  float block = max(1.0, floor(3.0 * uDpr / uDetail + 0.5));  // one dither dot: 3 CSS px, in whole device px
  vec2 cellPx = floor(vUv * uRes / block);
  vec2 cellUv = (cellPx + 0.5) * block / uRes;
  float l = clamp(luma(photo(cellUv)) * 1.15 - 0.05, 0.0, 1.0);
  float t = bayer8(cellPx) - 0.5;
  // Two steps between three tones: ink → accent → paper.
  float v = clamp(l * 2.0 + t * 0.9, 0.0, 2.0);
  vec3 tone = v < 1.0 ? (v < 0.5 ? uInk : uAccent) : (v < 1.5 ? uAccent : uPaper);

  // The developed part shows the photograph: from the top down as the picture rises, plus a patch at the pointer.
  float n = fbm(aspectUv(vUv) * 4.0 + uTime * 0.05) * 0.18;
  float develop = smoothstep(0.3, 0.8, uScroll) * 1.3;
  float edge = (1.0 - vUv.y) + n;
  float developed = 1.0 - smoothstep(develop - 0.03, develop + 0.03, edge);
  float d = distance(aspectUv(vUv), aspectUv(uPointer)) + n * 0.3;
  developed = max(developed, (1.0 - smoothstep(0.12, 0.2, d)) * uHover);
  float dithered = uProgress * (1.0 - developed);
  outColor = vec4(mix(photo(vUv), tone, dithered), 1.0);
}`;

/** @type {import('../contract').SceneModule['mount']} */
export function mount(host, opts) {
  return mountImagePass(host, opts, { fragment, entrance: 0.9, stillProgress: 1 });
}
