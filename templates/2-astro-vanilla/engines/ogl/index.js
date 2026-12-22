// @ts-check
/**
 * OGL engine adapter: renderer creation, pixel-ratio cap, resize, context loss and disposal.
 * Scenes build on this; only engines/ and scenes/ may import 'ogl' (lint rule).
 */
import { Renderer } from 'ogl';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ maxDpr: number, signal: AbortSignal, model?: boolean, onContextLost?: () => void }} opts
 */
export function createOglEngine(canvas, { maxDpr, signal, model = false, onContextLost }) {
  const renderer = new Renderer({
    canvas,
    dpr: Math.min(window.devicePixelRatio || 1, maxDpr),
    alpha: model,
    antialias: model,
    depth: model,
    webgl: 2,
    powerPreference: 'default',
  });
  if (!renderer.isWebgl2) throw new Error('WebGL 2 is not available');
  const gl = renderer.gl;
  let disposed = false;
  /** @type {Array<() => void>} */
  const cleanups = [];

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (!disposed) onContextLost?.();
  }, { signal });

  return {
    renderer,
    gl,
    /** The caller caps `dpr` (site-scene.js), so a page can change the cap while the scene runs. @param {number} width @param {number} height @param {number} dpr */
    resize(width, height, dpr) {
      renderer.dpr = dpr;
      renderer.setSize(Math.max(1, width), Math.max(1, height));
    },
    /**
     * Draws one frame. A lab page can install `globalThis.__siteSceneProbe` to time it on the GPU;
     * production pages never set it, so this is one property read per frame.
     * @param {import('ogl').Mesh} scene
     */
    draw(scene) {
      const probe = /** @type {{ measure?: (gl: WebGL2RenderingContext, fn: () => void) => void } | undefined} */ (
        /** @type {any} */ (globalThis).__siteSceneProbe);
      if (probe?.measure) probe.measure(/** @type {WebGL2RenderingContext} */ (gl), () => renderer.render({ scene }));
      else renderer.render({ scene });
    },
    /** Register GPU resources to free on dispose. @param {() => void} fn */
    track(fn) {
      cleanups.push(fn);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const fn of cleanups.splice(0)) {
        try { fn(); } catch { /* already gone */ }
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

/** Converts any CSS colour (including oklch) to linear-ish [r, g, b] in 0..1 via a 1×1 2D canvas. @param {string} css */
export function cssColorToRgb(css) {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
  ctx.fillStyle = css || '#000';
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/**
 * The focal point the poster is cropped around, as a GL uniform: [x, y] in 0..1 with y up. It is read from the
 * poster's computed object-position (styles/focus.css sets it from data-focus-x/-y), so the canvas crops exactly
 * like the poster it fades in over. Centre when there is no poster or the position is not in percents.
 * @param {Element | null} poster @returns {[number, number]}
 */
export function objectFocus(poster) {
  if (!(poster instanceof HTMLImageElement)) return [0.5, 0.5];
  const [x, y] = getComputedStyle(poster).objectPosition.split(/\s+/)
    .map((v) => (v.endsWith('%') ? Number.parseFloat(v) / 100 : 0.5));
  const clamp = (/** @type {number | undefined} */ n) => (n === undefined || !Number.isFinite(n) ? 0.5 : Math.min(1, Math.max(0, n)));
  return [clamp(x), 1 - clamp(y)];
}
