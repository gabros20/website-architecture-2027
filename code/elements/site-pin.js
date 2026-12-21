// @ts-check
/**
 * <site-pin><div data-pin-stage>…</div></site-pin>
 * Adapted from motion-pin. CSS sticky pins the stage. Its own box is the ruler,
 * never innerHeight, which follows the iOS toolbar. Writes --p on the stage
 * and data-state=before|active|after. Fires site-pin:progress on change for a pinned scene. Without motion, show the print in flow.
 * data-steps="n": a stepped pin, for a scene that moves between stops rather than with the scrollbar. When a scroll
 * comes to rest inside the runway, the page glides on to the next of n evenly spaced stops in the direction it
 * moved, or back to the one it left if it barely moved. Input is never intercepted: only where a scroll stops.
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
    const steps = Math.max(0, Number(this.dataset.steps) || 0) - 1;
    let left = 0, settle = 0;
    const rest = () => {
      clearTimeout(settle);
      settle = 0;
      const p = Math.min(1, Math.max(0, (scrollY - top) / range));
      if (steps < 1 || prefersReducedMotion() || p <= 0 || p >= 1) { left = p; return; }
      const at = p * steps, from = left * steps;
      // Within 5% of a stop counts as on it, so a sub-pixel overshoot doesn't skip a stone.
      const k = at > from + 0.05 ? Math.ceil(at - 0.05) : at < from - 0.05 ? Math.floor(at + 0.05) : Math.round(at);
      left = k / steps;
      const y = top + left * range;
      if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'smooth' });
    };
    if (steps > 0) {
      // scrollend where the browser has it; elsewhere, a pause in scroll events.
      if ('onscrollend' in window) addEventListener('scrollend', rest, { signal });
      else addEventListener('scroll', () => { clearTimeout(settle); settle = window.setTimeout(rest, 160); }, { passive: true, signal });
    }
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
      clearTimeout(settle);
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
