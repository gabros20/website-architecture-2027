// @ts-check
/**
 * ink-reveal: a moving highlight on [data-light], otherwise a photograph with an inked edge that breathes and leans toward the pointer. It takes over from
 * the poster, so its first frame is the whole photograph: nothing un-develops when the canvas fades in. Implements the SceneModule contract (scenes/contract.d.ts) on the OGL engine.
 */
import { Program, Mesh, Triangle, Texture } from 'ogl';
import { createOglEngine, cssColorToRgb, objectFocus } from '../../engines/ogl/index.js';

const vertex = /* glsl */ `#version 300 es
in vec2 position; in vec2 uv; out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position, 0.0, 1.0); }`;

const fragment = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D uTex; uniform vec2 uRes; uniform vec2 uImg; uniform vec2 uFocus;
uniform float uTime; uniform float uProgress; uniform bool uLight; uniform vec2 uPointer;
uniform vec3 uInk; uniform vec3 uPaper;
// object-fit: cover anchored at uFocus, the same maths as object-position (offset = (1 - visible) * focus).
vec2 cover(vec2 uv) {
  float ra = uRes.x / uRes.y, ri = uImg.x / uImg.y;
  vec2 s = ra > ri ? vec2(1.0, ri / ra) : vec2(ra / ri, 1.0);
  return (uv - uFocus) * s + uFocus;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
  vec3 img = texture(uTex, cover(vUv)).rgb;
  float influence = 1.0 - smoothstep(0.0, 0.45, distance(vUv * aspect, uPointer * aspect));
  // On the folded print only light moves. The first frame always matches the poster.
  if (uLight) {
    float wave = sin(6.0 * vUv.x - 2.0 * vUv.y - uTime * 0.85);
    float sheen = wave * 0.085 + influence * 0.14;
    outColor = vec4(img * (1.0 + uProgress * sheen), 1.0);
    return;
  }
  float n = fbm(vUv * aspect * 2.6 + vec2(uTime * 0.025, -uTime * 0.018));
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float reveal = 0.28 + edge * 1.6 - n * 0.45 + influence * 0.12;
  float mask = smoothstep(0.0, 0.05, reveal);
  float rim = 1.0 - smoothstep(0.0, 0.05, abs(reveal - 0.025));
  vec3 col = mix(uPaper, img, mask);
  col = mix(col, uInk, rim * 0.8);
  outColor = vec4(mix(img, col, uProgress), 1.0);
}`;

/** @type {import('../contract').SceneModule['mount']} */
export async function mount(host, { canvas, assets, ticker, signal, reducedMotion, maxDpr }) {
  // Use the responsive poster as the texture when it is also the artwork.
  // This avoids fetching a second, larger hero and keeps the hand-off pixel-aligned.
  const poster = host.querySelector('img.site-scene__poster');
  const image = poster instanceof HTMLImageElement ? poster : new Image();
  if (!poster) {
    image.crossOrigin = 'anonymous';
    image.src = assets.image;
  }
  await image.decode();
  if (signal.aborted) throw new DOMException('aborted', 'AbortError');

  const engine = createOglEngine(canvas, { maxDpr, signal });
  const { gl } = engine;
  const style = getComputedStyle(host);
  const texture = new Texture(gl, { image, generateMipmaps: false });
  const geometry = new Triangle(gl);
  const program = new Program(gl, {
    vertex,
    fragment,
    uniforms: {
      uTex: { value: texture },
      uRes: { value: [1, 1] },
      uImg: { value: [image.naturalWidth, image.naturalHeight] },
      uFocus: { value: objectFocus(poster) },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uLight: { value: host.hasAttribute('data-light') },
      uPointer: { value: [0.5, 0.5] },
      uInk: { value: cssColorToRgb(style.getPropertyValue('--color-text')) },
      uPaper: { value: cssColorToRgb(style.getPropertyValue('--color-surface')) },
    },
  });
  const mesh = new Mesh(gl, { geometry, program });
  engine.track(() => { geometry.remove(); program.remove(); gl.deleteTexture(texture.texture); });

  const u = program.uniforms;
  const target = [0.5, 0.5];
  let reduced = reducedMotion;
  let playing = false;
  /** @type {null | (() => void)} */
  let unsubscribe = null;
  let disposed = false;

  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    target[0] = (e.clientX - r.left) / r.width;
    target[1] = 1 - (e.clientY - r.top) / r.height;
  }, { passive: true, signal });

  const draw = () => engine.draw(mesh);

  /** @param {number} _time @param {number} deltaMs */
  const tick = (_time, deltaMs) => {
    const dt = Math.min(deltaMs, 50) / 1000;
    u.uTime.value += dt;
    u.uProgress.value = Math.min(1, u.uProgress.value + dt);
    u.uPointer.value[0] += (target[0] - u.uPointer.value[0]) * 0.06;
    u.uPointer.value[1] += (target[1] - u.uPointer.value[1]) * 0.06;
    draw();
  };

  const rect = host.getBoundingClientRect();
  engine.resize(rect.width, rect.height, Math.min(window.devicePixelRatio || 1, maxDpr));
  u.uRes.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  draw(); // first valid frame before mount resolves

  /** @type {import('../contract').SceneInstance} */
  const instance = {
    play() {
      if (disposed || reduced || playing) return;
      playing = true;
      unsubscribe = ticker.add(tick);
    },
    pause() {
      playing = false;
      unsubscribe?.();
      unsubscribe = null;
    },
    resize(width, height, dpr) {
      engine.resize(width, height, dpr);
      u.uRes.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      draw();
    },
    setReducedMotion(value) {
      reduced = value;
      if (value) {
        instance.pause();
        instance.renderStill?.();
      }
    },
    renderStill() {
      u.uProgress.value = 0;
      draw();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      instance.pause();
      engine.dispose();
    },
  };
  return instance;
}
