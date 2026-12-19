// @ts-check
/**
 * <site-pin><div data-pin-stage>…</div></site-pin>
 * Adapted from motion-pin. CSS sticky pins the stage. Its own box is the ruler,
 * never innerHeight, which follows the iOS toolbar. Writes --p on the stage
 * and data-state=before|active|after. Fires site-pin:progress on change for a pinned scene. Without motion, show the print in flow.
 * Dependencies: motion/arrival, motion/reduced and the shared ticker while visible.
 */
import { arrival } from '../motion/arrival.js';
import { onReducedMotionChange, prefersReducedMotion } from '../motion/reduced.js';

export class SitePin extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;

  async connectedCallback() {
    this.#life = new AbortController();
    const { signal } = this.#life;
    const stage = /** @type {HTMLElement | null} */ (this.querySelector(':scope > [data-pin-stage]'));
    if (!stage) return;
    await arrival();
    if (signal.aborted) return;
    const hasScene = !!stage.querySelector('site-scene');
    let top = 0, range = 1, progress = -1, visible = false;
    /** @type {(() => void) | undefined} */
    let off;
    const tick = () => {
      const p = Math.min(1, Math.max(0, (scrollY - top) / range));
      if (p === progress) return;
      progress = p;
      stage.style.setProperty('--p', p.toFixed(4));
      if (hasScene) this.dispatchEvent(new Event('site-pin:progress'));
      this.dataset.state = p <= 0 ? 'before' : p >= 1 ? 'after' : 'active';
    };
    const measure = () => {
      if (signal.aborted || prefersReducedMotion()) return;
      top = this.getBoundingClientRect().top + scrollY;
      range = Math.max(1, this.offsetHeight - stage.offsetHeight);
      tick();
    };
    const stop = () => { off?.(); off = undefined; };
    const sync = async () => {
      if (signal.aborted) return;
      if (prefersReducedMotion()) {
        stop();
        progress = -1;
        stage.style.removeProperty('--p');
        delete this.dataset.state;
        return;
      }
      measure();
      if (!visible || document.hidden) return stop();
      const { ticker } = await import('../motion/ticker.js');
      if (!signal.aborted && visible && !document.hidden && !prefersReducedMotion()) off ??= ticker.add(tick);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(this);
    ro.observe(stage);
    ro.observe(document.body);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; void sync(); });
    io.observe(this);
    signal.addEventListener('abort', () => {
      ro.disconnect();
      io.disconnect();
      stop();
      delete this.dataset.state;
      stage.style.removeProperty('--p');
    });
    window.addEventListener('pageshow', sync, { signal });
    window.addEventListener('pagehide', stop, { signal });
    document.addEventListener('visibilitychange', sync, { signal });
    document.fonts.ready.then(measure);
    onReducedMotionChange(sync, signal);
    this.setAttribute('data-ready', '');
    measure();
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
    this.removeAttribute('data-ready');
  }
}

if (!customElements.get('site-pin')) customElements.define('site-pin', SitePin);
