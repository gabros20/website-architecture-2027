// @ts-check
/**
 * <site-scene scene="ink-reveal" load="visible|interaction" data-assets='{"image":"/…"}'>
 *   <picture class="site-scene__poster">…</picture>          poster: always in the HTML, first paint never waits
 *   <button data-scene-start hidden?>Reveal</button>         required for load="interaction"
 *   <p data-scene-status role="status"></p>                  optional live region for errors
 * </site-scene>
 *
 * Loads its scene by tier, never before first paint, during a page transition or while prerendering
 * (motion/arrival.js); checks reduced motion and
 * WebGL 2 first; reveals the canvas only after its first frame has been presented; falls back to the poster on any error or
 * context loss; pauses off-screen, in hidden tabs and on pagehide; resumes from the back-forward cache
 * without a second instance; at most one heavy scene animates at a time.
 * A page can change it while it runs: another `scene` attribute mounts that scene in its place, `data-max-dpr`
 * redraws at that pixel ratio, `tune({ detail, repeat })` passes settings on, and `start()` loads it now.
 * State for CSS and tests: data-state (loading | ready | error), data-playing while animating.
 * Events: `site-scene:ready`, `site-scene:error` (bubbling). User Timing, for DevTools and elements/site-meter.js:
 * marks `site-scene:start` (detail { id, trigger }), `site-scene:code` (module evaluated), `site-scene:frame` (first
 * frame presented) and a measure `site-scene:load` from start to frame. `stats()` returns the scene's own counters. Dependencies: motion/arrival.js, scenes/registry.js and
 * motion/ticker.js (both loaded lazily). Reduced motion: visible-tier scenes keep the poster; interaction-tier scenes render a still.
 */
import { prefersReducedMotion, onReducedMotionChange } from '../motion/reduced.js';
import { arrival } from '../motion/arrival.js';

/** @type {Set<SiteScene>} */
const playing = new Set();

function webgl2Supported() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** Resolves once a frame drawn before the call has reached the screen: two animation frames later. */
const presented = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))));

/** @param {string} name @param {Record<string, string>} detail */
const mark = (name, detail) => performance.mark(`site-scene:${name}`, { detail });

/** @param {() => void} fn */
const whenIdle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));

/** The DPR cap: 2, or 1.5 under 768 px; `data-max-dpr` lowers (or, in a lab, raises) it for one scene. @param {HTMLElement} el */
const maxDpr = (el) => Math.min(window.devicePixelRatio || 1, Number(el.dataset.maxDpr) || (innerWidth < 768 ? 1.5 : 2));

/**
 * One signal that aborts when either does. AbortSignal.any is Safari 17.4 / Firefox 124 / Chrome 116;
 * below that, link them by hand so the scene still mounts.
 * @param {AbortSignal} a @param {AbortSignal} b @returns {AbortSignal}
 */
function either(a, b) {
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([a, b]);
  const both = new AbortController();
  for (const s of [a, b]) {
    if (s.aborted) { both.abort(s.reason); break; }
    s.addEventListener('abort', () => both.abort(s.reason), { once: true, signal: both.signal });
  }
  return both.signal;
}

/** Resolves once the scene's poster image has loaded (or failed) and a frame has been presented with it. @param {HTMLElement} el */
function posterPainted(el) {
  const img = el.querySelector('img');
  const loaded = !img || img.complete ? Promise.resolve()
    : new Promise((resolve) => { img.addEventListener('load', resolve, { once: true }); img.addEventListener('error', resolve, { once: true }); });
  return loaded.then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

export class SiteScene extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;
  /** @type {AbortController | null} */ #mount = null;
  /** @type {import('../scenes/contract').SceneInstance | null} */ #instance = null;
  /** @type {HTMLCanvasElement | null} */ #canvas = null;
  /** @type {ResizeObserver | null} */ #resize = null;
  /** @type {'idle' | 'loading' | 'ready' | 'error'} */ #state = 'idle';
  /** @type {import('../scenes/contract').SceneSettings} */ #settings = {};
  #visible = false;
  #paused = false;

  static observedAttributes = ['scene', 'data-max-dpr'];

  /** @param {string} name @param {string | null} before @param {string | null} now */
  attributeChangedCallback(name, before, now) {
    // Before a scene has begun to load there is nothing to change: #load reads the attributes then.
    if (before === now || !this.dataset.state) return;
    if (name === 'scene') {
      this.#teardown();
      this.#state = 'idle';
      this.#load(true);
    } else this.#instance?.resize(this.clientWidth, this.clientHeight, maxDpr(this));
  }

  /** Loads the scene now, whatever its tier: the visitor asked for it. Under reduced motion it draws a still. */
  start() {
    return this.#load(true);
  }

  /** @param {import('../scenes/contract').SceneSettings} settings */
  tune(settings) {
    Object.assign(this.#settings, settings);
    this.#instance?.tune?.(settings);
  }

  connectedCallback() {
    this.#life = new AbortController();
    const signal = this.#life.signal;
    const load = this.getAttribute('load') ?? 'visible';
    const button = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-scene-start]'));

    this.#paused = false;
    const toggle = this.querySelector('[data-scene-toggle]');
    toggle?.addEventListener('click', () => {
      this.#paused = !this.#paused;
      this.#syncPlayback();
    }, { signal });

    const visibility = new IntersectionObserver(([e]) => {
      this.#visible = e.isIntersecting;
      this.#syncPlayback();
    });
    visibility.observe(this);
    signal.addEventListener('abort', () => visibility.disconnect());

    if (load === 'interaction') {
      if (button) {
        button.hidden = false;
        button.disabled = false;
        button.addEventListener('click', () => this.#load(true), { signal });
      }
    } else {
      const near = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting || prefersReducedMotion()) return;
        near.disconnect();
        // Poster first: the scene's code waits until the poster it replaces is painted. Above the fold that poster
        // is usually the page's largest paint, and code fetched before it only competes with it.
        posterPainted(this).then(() => whenIdle(() => this.#load()));
      }, { rootMargin: '50% 0px' });
      near.observe(this);
      onReducedMotionChange((reduced) => {
        if (!reduced && this.#state === 'idle') {
          near.unobserve(this);
          near.observe(this);
        }
      }, signal);
      signal.addEventListener('abort', () => near.disconnect());
    }

    document.addEventListener('visibilitychange', () => this.#syncPlayback(), { signal });
    window.addEventListener('pagehide', () => this.#instance?.pause(), { signal });
    window.addEventListener('pageshow', (e) => e.persisted && this.#syncPlayback(), { signal });
    onReducedMotionChange((reduced) => {
      this.#instance?.setReducedMotion(reduced);
      this.#syncPlayback();
    }, signal);
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
    this.#teardown();
    this.#state = 'idle';
  }

  async #load(asked = false) {
    const life = this.#life;
    if (this.#state === 'loading' || this.#state === 'ready' || !life) return;
    // Claimed before the first await: a second call (a click and the observer, a motion-setting change) during
    // the wait would otherwise mount a second scene.
    this.#state = 'loading';
    // Not while a view transition runs or while the page is prerendered: after the page has arrived.
    await arrival();
    if (this.#life !== life || life.signal.aborted) return; // removed (or removed and re-added) meanwhile
    if (!asked && this.getAttribute('load') !== 'interaction' && prefersReducedMotion()) {
      this.#state = 'idle';
      return;
    }
    this.dataset.state = 'loading';
    const id = this.getAttribute('scene') ?? '';
    const start = mark('start', { id, trigger: this.getAttribute('load') ?? 'visible' }).startTime;
    this.#mount = new AbortController();
    const signal = either(this.#mount.signal, this.#life.signal);
    const button = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-scene-start]'));
    if (button) button.disabled = true;

    try {
      if (!webgl2Supported()) throw new Error('unsupported');
      const [{ scenes }, { ticker }] = await Promise.all([import('../scenes/registry.js'), import('../motion/ticker.js')]);
      if (signal.aborted) return;
      const loader = scenes[id];
      if (!loader) throw new Error(`unknown scene "${id}"`);
      const mod = await loader();
      if (signal.aborted) return;
      mark('code', { id });

      const canvas = document.createElement('canvas');
      canvas.className = 'site-scene__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.addEventListener('webglcontextlost', () => this.#fail(new Error('context lost')), { signal });
      this.append(canvas);
      this.#canvas = canvas;

      const instance = await mod.mount(this, {
        canvas,
        assets: JSON.parse(this.dataset.assets ?? '{}'),
        ticker,
        signal,
        reducedMotion: prefersReducedMotion(),
        maxDpr: maxDpr(this),
      });
      if (signal.aborted) {
        instance.dispose();
        return;
      }
      // Drawn is not shown: wait until the first frame has been presented before fading the canvas in over the
      // poster, so the hand-off never shows a canvas the compositor hasn't received yet.
      await presented();
      if (signal.aborted) {
        instance.dispose();
        return;
      }
      mark('frame', { id });
      performance.measure('site-scene:load', { start, end: performance.now(), detail: { id } });
      this.#instance = instance;
      instance.tune?.(this.#settings);
      this.#resize = new ResizeObserver(([e]) => {
        const { width, height } = e.contentRect;
        this.#instance?.resize(width, height, maxDpr(this));
      });
      this.#resize.observe(this);
      this.#state = 'ready';
      this.dataset.state = 'ready';
      if (button) button.hidden = true;
      if (prefersReducedMotion()) instance.renderStill?.();
      this.#syncPlayback();
      this.dispatchEvent(new CustomEvent('site-scene:ready', { bubbles: true }));
    } catch (error) {
      // An aborted mount belongs to a scene that was removed or swapped: its errors are not the new scene's.
      if (!signal.aborted) this.#fail(/** @type {Error} */ (error));
    }
  }

  /** The scene's own counters (scenes that implement `stats()`), or undefined. */
  stats() {
    return this.#instance?.stats?.();
  }

  #syncPlayback() {
    const inst = this.#instance;
    if (!inst || this.#state !== 'ready') return;
    const toggle = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-scene-toggle]'));
    if (toggle) {
      toggle.hidden = prefersReducedMotion();
      toggle.setAttribute('aria-label', (this.#paused ? toggle.dataset.play : toggle.dataset.pause) ?? '');
      toggle.toggleAttribute('data-paused', this.#paused);
    }
    const shouldPlay = !this.#paused && this.#visible && document.visibilityState === 'visible' && !prefersReducedMotion();
    if (shouldPlay) {
      for (const other of playing) if (other !== this) other.#pauseForOther();
      playing.add(this);
      inst.play();
    } else {
      playing.delete(this);
      inst.pause();
    }
    this.toggleAttribute('data-playing', shouldPlay);
  }

  #pauseForOther() {
    playing.delete(this);
    this.#instance?.pause();
    this.removeAttribute('data-playing');
  }

  /** @param {Error} error */
  #fail(error) {
    this.#teardown();
    this.#state = 'error';
    this.dataset.state = 'error';
    const button = /** @type {HTMLButtonElement | null} */ (this.querySelector('[data-scene-start]'));
    if (button && this.getAttribute('load') === 'interaction') {
      button.disabled = false;
      button.hidden = false;
      button.textContent = this.dataset.labelRetry ?? button.textContent;
    }
    const status = this.querySelector('[data-scene-status]');
    if (status && error.message === 'unsupported') status.textContent = this.dataset.labelUnsupported ?? '';
    this.dispatchEvent(new CustomEvent('site-scene:error', { bubbles: true, detail: { message: error.message } }));
  }

  #teardown() {
    this.#mount?.abort();
    this.#mount = null;
    this.#resize?.disconnect();
    this.#resize = null;
    playing.delete(this);
    this.#instance?.dispose();
    this.#instance = null;
    this.#canvas?.remove();
    this.#canvas = null;
    this.querySelector('[data-scene-toggle]')?.setAttribute('hidden', '');
    delete this.dataset.state;
    this.removeAttribute('data-playing');
  }
}

if (!customElements.get('site-scene')) customElements.define('site-scene', SiteScene);
