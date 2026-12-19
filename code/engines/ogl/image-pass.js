// @ts-check
/**
 * One full-frame shader pass on OGL, usually over a photograph. The shared body of the image scenes (fluted-glass,
 * halftone-print, dither-develop) and of drawn ones (`image: false`): a scene supplies a fragment body,
 * its own uniforms and, if it keeps state of its own, a `setup` hook (whose tick can skip idle frames); this owns the texture, the pointer, scroll
 * position, the entrance, the shared ticker, the still frame and disposal.
 *
 * Uniforms every fragment gets (declared in `prelude`):
 *   uTex, uRes (device px), uImg (texture px), uFocus (the poster's focal point, 0..1, y up), uDpr, uTime (s), uProgress (entrance 0→1, eased),
 *   uPointer (0..1, y up, smoothed), uHover (0→1 while the pointer is over the host), uSpeed (pointer speed, smoothed),
 *   uScroll (0 as the host enters the viewport at the bottom → 1 as it leaves at the top),
 *   uExit (0 while the host's top is in view → 1 once it has scrolled a full height past the top),
 *   uInk, uPaper, uAccent (from the theme tokens, so a scene follows data-theme).
 * The first frame is drawn with uProgress = 0; a scene's fragment must then match the poster, so the canvas
 * can fade in over it without a jump.
 */
import { Program, Mesh, Triangle, Texture } from 'ogl';
import { createOglEngine, cssColorToRgb, objectFocus } from './index.js';

const vertex = /* glsl */ `#version 300 es
in vec2 position; in vec2 uv; out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position, 0.0, 1.0); }`;

export const prelude = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D uTex; uniform vec2 uRes; uniform vec2 uImg; uniform vec2 uFocus; uniform float uDpr;
uniform float uTime; uniform float uProgress; uniform vec2 uPointer; uniform float uHover; uniform float uSpeed;
uniform float uScroll; uniform float uExit;
uniform vec3 uInk; uniform vec3 uPaper; uniform vec3 uAccent;
// object-fit: cover anchored at uFocus, the same maths as object-position (offset = (1 - visible) * focus).
vec2 cover(vec2 uv) {
  float ra = uRes.x / uRes.y, ri = uImg.x / uImg.y;
  vec2 s = ra > ri ? vec2(1.0, ri / ra) : vec2(ra / ri, 1.0);
  return (uv - uFocus) * s + uFocus;
}
vec3 photo(vec2 uv) { return texture(uTex, cover(uv)).rgb; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
vec2 aspectUv(vec2 uv) { return uv * vec2(uRes.x / uRes.y, 1.0); }
`;

/** @param {number} t */
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Resolves at the next animation frame: activation steps each get their own frame. */
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/**
 * Decodes off the main thread: the image is fetched (from the HTTP cache when the poster already loaded it) and
 * decoded by createImageBitmap, flipped for GL here because WebGL ignores UNPACK_FLIP_Y for ImageBitmap.
 * Returns null where that path fails (a cross-origin store without CORS); the caller then uploads the <img>.
 * @param {string} src @param {AbortSignal} signal
 */
async function decodeBitmap(src, signal) {
  try {
    const response = await fetch(src, { signal });
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }
}

/**
 * Compiles and links the program once without blocking, where KHR_parallel_shader_compile exists, waiting a frame
 * at a time; the engine's own (synchronous) compile of the same source then hits the driver's cache.
 * @param {WebGL2RenderingContext} gl @param {string} vs @param {string} fs @param {AbortSignal} signal
 */
async function warmProgram(gl, vs, fs, signal) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (!ext) return;
  const v = /** @type {WebGLShader} */ (gl.createShader(gl.VERTEX_SHADER));
  const f = /** @type {WebGLShader} */ (gl.createShader(gl.FRAGMENT_SHADER));
  const program = /** @type {WebGLProgram} */ (gl.createProgram());
  gl.shaderSource(v, vs);
  gl.shaderSource(f, fs);
  gl.compileShader(v);
  gl.compileShader(f);
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  while (!signal.aborted && !gl.getProgramParameter(program, ext.COMPLETION_STATUS_KHR)) await nextFrame();
  gl.deleteProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
}

/**
 * @typedef {{ tick?: (dt: number) => boolean | void, still?: () => void }} ImagePassHooks  tick returning false skips that frame's draw
 * @typedef {{
 *   fragment: string,
 *   uniforms?: Record<string, { value: unknown }>,
 *   entrance?: number,
 *   stillProgress?: number,
 *   image?: boolean,
 *   setup?: (ctx: { host: HTMLElement, uniforms: Record<string, { value: any }>, signal: AbortSignal }) => ImagePassHooks | void,
 * }} ImagePassSpec
 */

/**
 * @param {HTMLElement} host
 * @param {import('../../scenes/contract').SceneMountOptions} opts
 * @param {ImagePassSpec} spec
 * @returns {Promise<import('../../scenes/contract').SceneInstance>}
 */
export async function mountImagePass(host, { canvas, assets, ticker, signal, reducedMotion, maxDpr }, spec) {
  const probe = /** @type {{ mark?: (name: string, ms: number) => void } | undefined} */ (
    /** @type {any} */ (globalThis).__siteSceneProbe);
  const t0 = performance.now();
  const aborted = () => { if (signal.aborted) throw new DOMException('aborted', 'AbortError'); };

  // Activation is spread over frames so none of them stalls: decode off the main thread, compile without
  // blocking, upload in a frame of its own, then draw. The responsive poster's URL is the source when there is
  // one: no second download, and the hand-off is pixel-aligned.
  const usesImage = spec.image !== false;
  /** @type {ImageBitmap | HTMLImageElement | null} */
  let source = null;
  if (usesImage) {
    const poster = host.querySelector('img.site-scene__poster');
    if (poster instanceof HTMLImageElement && !poster.complete) await poster.decode().catch(() => {});
    aborted();
    const src = poster instanceof HTMLImageElement && poster.currentSrc ? poster.currentSrc : assets.image;
    source = await decodeBitmap(src, signal);
    if (!source) {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = src;
      await image.decode();
      source = image;
    }
    aborted();
  }
  const bitmap = source instanceof ImageBitmap;
  const t1 = performance.now();

  const engine = createOglEngine(canvas, { maxDpr, signal });
  const { gl } = engine;
  if (bitmap) engine.track(() => /** @type {ImageBitmap} */ (source).close());
  const rect = host.getBoundingClientRect();
  engine.resize(rect.width, rect.height, Math.min(window.devicePixelRatio || 1, maxDpr));
  await warmProgram(/** @type {WebGL2RenderingContext} */ (gl), vertex, spec.fragment, signal);
  aborted();

  const style = getComputedStyle(host);
  const width = source instanceof ImageBitmap ? source.width : source?.naturalWidth ?? 1;
  const height = source instanceof ImageBitmap ? source.height : source?.naturalHeight ?? 1;
  // Mipmaps only when the picture is drawn smaller than it is; building them for a big texture costs a frame.
  const mipmaps = width > gl.drawingBufferWidth * 1.5;
  const texture = source && new Texture(gl, {
    // OGL types `image` as HTMLImageElement-like; it uploads an ImageBitmap through the same texImage2D call.
    image: /** @type {HTMLImageElement} */ (/** @type {unknown} */ (source)),
    flipY: !bitmap,
    generateMipmaps: mipmaps,
    minFilter: mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    magFilter: gl.LINEAR,
  });
  const geometry = new Triangle(gl);
  const program = new Program(gl, {
    vertex,
    fragment: spec.fragment,
    uniforms: {
      ...(texture && { uTex: { value: texture } }),
      uRes: { value: [1, 1] },
      uImg: { value: [width, height] },
      uFocus: { value: objectFocus(host.querySelector('img.site-scene__poster')) },
      uDpr: { value: 1 },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPointer: { value: [0.5, 0.5] },
      uHover: { value: 0 },
      uSpeed: { value: 0 },
      uScroll: { value: 0 },
      uExit: { value: 0 },
      uInk: { value: cssColorToRgb(style.getPropertyValue('--color-text')) },
      uPaper: { value: cssColorToRgb(style.getPropertyValue('--color-surface')) },
      uAccent: { value: cssColorToRgb(style.getPropertyValue('--color-accent')) },
      ...spec.uniforms,
    },
  });
  const mesh = new Mesh(gl, { geometry, program });
  engine.track(() => { geometry.remove(); program.remove(); if (texture) gl.deleteTexture(texture.texture); });
  if (texture) {
    await nextFrame();
    aborted();
    texture.update(); // the upload, in its own frame
  }
  await nextFrame();
  aborted();

  /** @type {Record<string, { value: any }>} */
  const u = program.uniforms;
  const hooks = spec.setup?.({ host, uniforms: u, signal }) ?? {};
  const entrance = spec.entrance ?? 1.4;
  // The effect starts once the canvas has finished fading in over the poster, so nothing jumps during the fade.
  const delay = parseFloat(getComputedStyle(canvas).transitionDuration) || 0;
  const target = [0.5, 0.5];
  let hoverTarget = 0;
  let clock = -delay;
  let wasActive = true; // a scene that skips idle frames still draws the one that returns it to rest
  let reduced = reducedMotion;
  let playing = false;
  let disposed = false;
  /** @type {null | (() => void)} */
  let unsubscribe = null;

  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    target[0] = (e.clientX - r.left) / r.width;
    target[1] = 1 - (e.clientY - r.top) / r.height;
    hoverTarget = e.pointerType === 'mouse' ? 1 : 0.8;
  }, { passive: true, signal });
  host.addEventListener('pointerleave', () => { hoverTarget = 0; }, { passive: true, signal });

  const readScroll = () => {
    const r = host.getBoundingClientRect();
    const vh = innerHeight || 1;
    u.uScroll.value = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
    u.uExit.value = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
  };

  /** @param {number} width @param {number} height @param {number} dpr */
  const size = (width, height, dpr) => {
    engine.resize(width, height, dpr);
    u.uRes.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    u.uDpr.value = gl.drawingBufferWidth / Math.max(1, width);
  };

  const draw = () => engine.draw(mesh);

  /** @param {number} _time @param {number} deltaMs */
  const tick = (_time, deltaMs) => {
    const dt = Math.min(deltaMs, 50) / 1000;
    u.uTime.value += dt;
    clock = Math.min(entrance, clock + dt);
    u.uProgress.value = easeInOut(Math.max(0, clock) / entrance);
    const [px, py] = u.uPointer.value;
    const nx = px + (target[0] - px) * 0.08;
    const ny = py + (target[1] - py) * 0.08;
    u.uSpeed.value += (Math.min(1, Math.hypot(nx - px, ny - py) * 40) - u.uSpeed.value) * 0.1;
    u.uPointer.value = [nx, ny];
    u.uHover.value += (hoverTarget - u.uHover.value) * 0.07;
    readScroll();
    const active = hooks.tick ? hooks.tick(dt) !== false : true;
    if (!active && !wasActive) return;
    wasActive = active;
    draw();
  };

  size(rect.width, rect.height, Math.min(window.devicePixelRatio || 1, maxDpr));
  readScroll();
  draw(); // first valid frame, uProgress = 0: matches the poster
  if (probe?.mark) {
    // Lab only: wait for the GPU so the number includes the draw.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    probe.mark('decode', t1 - t0);
    probe.mark('first-frame', performance.now() - t1);
    probe.mark('texture', width * height);
    probe.mark('mipmaps', mipmaps ? 1 : 0);
  }

  /** @type {import('../../scenes/contract').SceneInstance} */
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
      size(width, height, dpr);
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
      u.uProgress.value = spec.stillProgress ?? 1;
      u.uHover.value = 0;
      u.uSpeed.value = 0;
      readScroll();
      hooks.still?.();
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
