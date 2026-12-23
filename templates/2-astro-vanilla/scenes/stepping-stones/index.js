// @ts-check
/**
 * Scene "stepping-stones": the complexity ladder as stones rising left to right. Each stone carries a red block as
 * high as the framework JavaScript a visitor downloads by default at that step. Scroll walks the camera from an
 * overview to each stone in turn. Geometry is built here (no model file, no texture: zero asset bytes), merged
 * into one mesh, so a frame is one draw call. It draws only when the pin's progress or the size changes.
 *
 * Reads from the nearest [data-values] ancestor (written by src/components/sections/Path.astro):
 *   data-values="0,0,0,58,58,114"  KB per stone · data-open="4" hatched tops · data-here="2" the ringed stone
 */
import { Geometry, Mesh, Program } from 'ogl';
import { createOglEngine, cssColorToRgb } from '../../engines/ogl/index.js';
import { nextFrame, warmProgram } from '../../engines/ogl/activation.js';
import { vertex, fragment } from './look.js';

const SLAB = 0.7;      // half width of a stone
const STEP_X = 1.75;   // stone spacing
const RISE = 0.24;     // each stone is this much taller than the last
const BASE = 0.3;      // height of the first stone
const BLOCK = 0.32;    // half width of a red block
const TALLEST = 1.5;   // height of the largest value's block

/** @param {number} a @param {number} b @param {number} t */
const mix = (a, b, t) => a + (b - a) * t;
/** @param {number} t */
const ease = (t) => { const x = Math.min(1, Math.max(0, (t - 0.15) / 0.7)); return x * x * (3 - 2 * x); };
/** sRGB 0–1 to linear, so the shader's lighting is done in linear light. @param {number[]} c */
const linear = (c) => c.map((v) => v ** 2.2);

/** Collects vertices for one merged mesh. */
function builder() {
  /** @type {number[]} */ const position = [];
  /** @type {number[]} */ const normal = [];
  /** @type {number[]} */ const mat = [];
  /** @type {number[]} */ const index = [];
  return {
    position, normal, mat, index,
    /** @param {number[]} p @param {number[]} n @param {number} m */
    vertex(p, n, m) { position.push(...p); normal.push(...n); mat.push(m); return mat.length - 1; },
    /** @param {number} a @param {number} b @param {number} c @param {number} d */
    quad(a, b, c, d) { index.push(a, b, c, a, c, d); },
  };
}

/**
 * A box with rounded edges: each face is a grid on the outer box, pulled onto the rounding by clamping to the inner
 * box. Grid lines are spaced by tan() so the normals turn in even steps. About 1,000 triangles at n = 4.
 * @param {ReturnType<typeof builder>} b @param {number[]} centre @param {number[]} half @param {number} r
 * @param {number} m material @param {number} n segments per rounded band @param {number} [topMat]
 */
function roundedBox(b, centre, half, r, m, n, topMat = m) {
  const inner = half.map((h) => h - r);
  /** @param {number} i */
  const coords = (i) => {
    const band = Array.from({ length: n }, (_, k) => inner[i] + r * Math.tan(((k + 1) / n) * (Math.PI / 4)));
    return [...band.slice().reverse().map((v) => -v), -inner[i], inner[i], ...band];
  };
  const axes = [coords(0), coords(1), coords(2)];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      const us = axes[u], vs = axes[v];
      const first = b.mat.length;
      for (const cv of vs) {
        for (const cu of us) {
          const q = [0, 0, 0];
          q[axis] = sign * half[axis]; q[u] = cu; q[v] = cv;
          const c = q.map((x, i) => Math.min(inner[i], Math.max(-inner[i], x)));
          const d = q.map((x, i) => x - c[i]);
          const len = Math.hypot(...d) || 1;
          const nrm = d.map((x) => x / len);
          b.vertex(c.map((x, i) => centre[i] + x + r * nrm[i]), nrm, axis === 1 && sign > 0 ? topMat : m);
        }
      }
      const w = us.length;
      for (let j = 0; j < vs.length - 1; j++) {
        for (let i = 0; i < w - 1; i++) {
          const a = first + j * w + i;
          // Winding: outward faces counter-clockwise.
          if (sign > 0) b.quad(a, a + 1, a + w + 1, a + w); else b.quad(a, a + w, a + w + 1, a + 1);
        }
      }
    }
  }
}

/** A flat ring lying on y. @param {ReturnType<typeof builder>} b @param {number[]} c @param {number} r0 @param {number} r1 */
function ring(b, c, r0, r1) {
  const first = b.mat.length, steps = 48;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    b.vertex([c[0] + x * r0, c[1], c[2] + z * r0], [0, 1, 0], 4);
    b.vertex([c[0] + x * r1, c[1], c[2] + z * r1], [0, 1, 0], 4);
  }
  for (let i = 0; i < steps; i++) { const a = first + i * 2; b.quad(a, a + 2, a + 3, a + 1); }
}

/** Column-major 4×4 matrices, just the two this scene needs. */
function perspective(/** @type {number} */ fovY, /** @type {number} */ aspect, /** @type {number} */ near, /** @type {number} */ far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
/** @param {number[]} eye @param {number[]} target */
function lookAt(eye, target) {
  const z = eye.map((e, i) => e - target[i]); const zl = Math.hypot(...z); z.forEach((_, i) => { z[i] /= zl; });
  const x = [z[2], 0, -z[0]]; const xl = Math.hypot(...x); x.forEach((_, i) => { x[i] /= xl; });
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const dot = (/** @type {number[]} */ a) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1];
}
/** @param {number[]} a @param {number[]} b */
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}

/** The page colour behind the stage: the first ancestor with an opaque background. @param {Element} el */
function backdrop(el) {
  for (let node = /** @type {Element | null} */ (el); node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor;
    if (bg && !/^rgba\(.*,\s*0\)$|^transparent$/.test(bg)) return bg;
  }
  return '#fff';
}

/** @type {import('../contract').SceneModule['mount']} */
export async function mount(host, { canvas, signal, maxDpr, ticker }) {
  const pin = host.closest('site-pin');
  const stage = host.closest('[data-pin-stage]');
  const source = /** @type {HTMLElement | null} */ (host.closest('[data-values]'));
  if (!pin || !(stage instanceof HTMLElement) || !source) throw new Error('Missing stepping-stones stage');
  const values = (source.dataset.values ?? '').split(',').map(Number).filter((v) => Number.isFinite(v));
  const open = new Set((source.dataset.open ?? '').split(',').filter(Boolean).map(Number));
  const here = source.dataset.here === undefined || source.dataset.here === '' ? -1 : Number(source.dataset.here);
  const count = Math.min(8, values.length);
  if (count < 1) throw new Error('No stones');
  const top = Math.max(...values, 1);

  // Geometry: built in two halves, a frame apart, so no activation frame runs long.
  const b = builder();
  const big = 40;
  const g = [b.vertex([-big, 0, -big], [0, 1, 0], 0), b.vertex([big, 0, -big], [0, 1, 0], 0), b.vertex([big, 0, big], [0, 1, 0], 0), b.vertex([-big, 0, big], [0, 1, 0], 0)];
  b.quad(g[0], g[3], g[2], g[1]);
  const stones = [];
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * STEP_X;
    const h = BASE + RISE * i;
    const block = (values[i] / top) * TALLEST;
    stones.push({ x, h, block });
    if (i === Math.ceil(count / 2)) { await nextFrame(); signal.throwIfAborted(); }
    roundedBox(b, [x, h / 2, 0], [SLAB, h / 2, SLAB], 0.07, 1, 4);
    if (block > 0) roundedBox(b, [x, h + block / 2, 0], [BLOCK, block / 2, BLOCK], 0.03, 2, 2, open.has(i) ? 3 : 2);
    if (i === here) ring(b, [x, h + 0.004, 0], SLAB - 0.2, SLAB - 0.12);
  }

  const engine = createOglEngine(canvas, { maxDpr, signal, model: true });
  const gl = /** @type {WebGL2RenderingContext & import('ogl').OGLRenderingContext} */ (engine.gl);
  try {
    const prefix = '#version 300 es\n';
    await warmProgram(gl, prefix + vertex, prefix + fragment, signal);
    signal.throwIfAborted();
    // Past the ground plane the canvas shows its clear colour: make that the page colour too (sRGB, no lighting).
    const page = cssColorToRgb(backdrop(stage));
    gl.clearColor(page[0], page[1], page[2], 1);
    const style = getComputedStyle(host);
    const colour = (/** @type {string} */ name, /** @type {string} */ fallback) => linear(cssColorToRgb(style.getPropertyValue(name).trim() || fallback));
    // A plain array: OGL resolves `stones[0]` only against Array values.
    const shadows = new Array(32).fill(0);
    stones.forEach((s, i) => shadows.splice(i * 4, 4, s.x, 0, SLAB, SLAB));
    const viewProj = { value: new Float32Array(16) };
    const shift = { value: [0, 0] };
    const eye = { value: [0, 0, 0] };
    const program = new Program(gl, {
      vertex: prefix + vertex, fragment: prefix + fragment,
      uniforms: {
        viewProj, shift, eye,
        paper: { value: colour('--color-surface', '#faf8f4') },
        mark: { value: colour('--color-mark', '#d9452b') },
        ink: { value: colour('--color-text', '#1a1a1a') },
        ground: { value: linear(page) },
        stones: { value: shadows },
        count: { value: count },
        focus: { value: 0 },
      },
    });
    engine.track(() => program.remove());
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) throw new Error('Stepping-stones shader failed');
    const geometry = new Geometry(gl, {
      position: { size: 3, data: new Float32Array(b.position) },
      normal: { size: 3, data: new Float32Array(b.normal) },
      mat: { size: 1, data: new Float32Array(b.mat) },
      index: { data: new Uint16Array(b.index) },
    });
    engine.track(() => geometry.remove());
    const mesh = new Mesh(gl, { geometry, program });
    await nextFrame();
    signal.throwIfAborted();

    // Camera stops: 0 is the overview, 1…count one stone each. Progress p in 0–1 walks them, easing between stops.
    const overview = { target: [0, 0.6 + RISE * count * 0.35, 0], dist: 6 + STEP_X * count * 1.15, yaw: -0.32, pitch: 0.42 };
    const stops = [overview, ...stones.map((s, i) => ({
      // Seen from the right: the stones already passed recede to the left, away from the text column.
      target: [s.x, s.h + s.block * 0.45 + 0.15, 0], dist: 8 + s.block * 1.2, yaw: 0.34 + (0.16 * i) / Math.max(1, count - 1), pitch: 0.34,
    }))];
    let aspect = 1;
    let dirty = true;
    let draws = 0;
    let last = -1;
    // Stepped, not scrubbed: the scroll picks the nearest stop, and the camera walks there on its own clock, so it
    // never rests between two stones. `shown` is the stop on screen (0 overview, i one stone each), written to the
    // stage as --s so the step text follows the camera, not the scrollbar.
    let shown = 0, from = 0, to = 0, started = 0, duration = 0;
    /** @type {(() => void) | undefined} */
    let walking;
    const draw = () => {
      if (!dirty && shown === last) return;
      dirty = false;
      last = shown;
      // Unrounded: rounded, it would name the stop while the last frames are still easing in.
      stage.style.setProperty('--s', String(shown));
      program.uniforms.focus.value = shown;
      const k = Math.min(count - 1, Math.floor(shown));
      const t = ease(shown - k);
      const a = stops[k], c = stops[Math.min(count, k + 1)];
      const target = a.target.map((v, i) => mix(v, c.target[i], t));
      const yaw = mix(a.yaw, c.yaw, t), pitch = mix(a.pitch, c.pitch, t);
      // A tall, narrow stage backs the camera off so the row still fits.
      const dist = mix(a.dist, c.dist, t) * Math.max(1, (k === 0 ? 1.25 * (1 - t) + 0.9 * t : 0.9) / aspect);
      const eyeAt = [target[0] + dist * Math.sin(yaw) * Math.cos(pitch), target[1] + dist * Math.sin(pitch), target[2] + dist * Math.cos(yaw) * Math.cos(pitch)];
      eye.value = eyeAt;
      viewProj.value.set(multiply(perspective(0.52, aspect, 0.1, 120), lookAt(eyeAt, target)));
      // Wide stages keep the text on the left: the subject sits right of centre. Narrow ones keep it above the text.
      shift.value = aspect > 1.15 ? [0.28, 0.02] : [0, 0.22];
      engine.draw(mesh);
      draws++;
    };
    const stopWalking = () => { walking?.(); walking = undefined; };
    const step = () => {
      const t = Math.min(1, (performance.now() - started) / duration);
      // In and out: a walk starts gently and settles on the stone.
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      shown = from + (to - from) * e;
      draw();
      if (t >= 1) stopWalking();
    };
    /** The stop nearest the scroll position: the bands meet halfway between stones. */
    const aim = () => {
      const p = Number(stage.style.getPropertyValue('--p')) || 0;
      const next = Math.round(p * count);
      if (next === to) return;
      from = shown;
      to = next;
      started = performance.now();
      duration = Math.min(1600, 700 + 250 * Math.abs(to - from));
      walking ??= ticker.add(step);
    };
    const pause = () => { pin.removeEventListener('site-pin:progress', aim); stopWalking(); };
    /** @type {import('../contract').SceneInstance} */
    const instance = {
      play() {
        pin.addEventListener('site-pin:progress', aim, { signal });
        // Arriving mid-runway (a reload, a link): start on the nearest stone, without a walk.
        shown = from = to = Math.round((Number(stage.style.getPropertyValue('--p')) || 0) * count);
        dirty = true;
        draw();
      },
      pause,
      resize(w, h, dpr) {
        const { renderer } = engine;
        if (!dirty && renderer.width === w && renderer.height === h && renderer.dpr === Math.min(dpr, maxDpr)) return;
        dirty = true;
        engine.resize(w, h, dpr);
        aspect = w / Math.max(1, h);
        draw();
      },
      setReducedMotion(reduced) { if (reduced) pause(); },
      stats: () => ({ draws }),
      dispose() { pause(); stage.style.removeProperty('--s'); engine.dispose(); },
    };
    instance.resize(host.clientWidth, host.clientHeight, maxDpr);
    return instance;
  } catch (error) {
    engine.dispose();
    throw error;
  }
}
