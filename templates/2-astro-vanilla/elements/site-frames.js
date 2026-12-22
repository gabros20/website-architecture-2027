// @ts-check
/**
 * <site-frames for="<id>" when="playing | scroll"><canvas></canvas> … [data-frames="typical | slow | late"]</site-frames>
 *
 * A live graph of the time between frames, from the reader's own browser. `for` names the element it watches:
 * a <site-scene> counts while it plays (`playing`), any other section while the page scrolls through it (`scroll`).
 * Each bar is one frame. The screen's own rhythm is the fastest steady pace seen so far (the 10th percentile, kept
 * across resets): with the median, a page that is slow on every frame would call itself normal. A bar over 1.5 times
 * the rhythm is a late frame, drawn in the accent colour. The times are the browser's frame timestamps, so work done inside a frame
 * can't blur them. Draws and writes a few times a second so that measuring doesn't cost frames.
 * Labels stay in the markup. Not a live region. Dependencies: motion/arrival.js and the shared ticker, while on screen.
 */
import { arrival } from '../motion/arrival.js';

const KEEP = 600;
const LATE = 1.5;
/** A longer gap is a tab switch or a paused debugger, not a frame. */
const GAP = 1000;

export class SiteFrames extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;
  /** @type {number[]} */ #times = [];
  #total = 0;
  #late = 0;

  async connectedCallback() {
    const life = (this.#life = new AbortController());
    const { signal } = life;
    await arrival();
    const target = document.getElementById(this.getAttribute('for') ?? '');
    if (signal.aborted || !target) return;
    const scroll = this.getAttribute('when') === 'scroll';
    let seen = false;
    let before = 0;
    let y = scrollY;
    let n = 0;
    /** @type {(() => void) | null} */
    let off = null;

    const tick = () => {
      const now = Number(document.timeline.currentTime ?? performance.now());
      const time = now - before;
      const moved = scrollY !== y;
      y = scrollY;
      // The first frame after a rest measures the rest, so it only starts the clock.
      if (before && time > 0 && time < GAP) this.#add(time);
      before = scroll && !moved ? 0 : now;
      if (++n % 6 === 0) this.#draw();
      if (n % 30 === 0) this.#write();
    };
    const sync = async () => {
      const on = seen && !document.hidden && (scroll || target.hasAttribute('data-playing'));
      if (!on) {
        if (off) { off(); off = null; this.#draw(); this.#write(); }
        return;
      }
      const { ticker } = await import('../motion/ticker.js');
      if (off || signal.aborted || !seen || document.hidden) return;
      before = 0;
      off = ticker.add(tick);
    };

    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; void sync(); });
    io.observe(target);
    const playing = new MutationObserver(() => void sync());
    playing.observe(target, { attributes: true, attributeFilter: ['data-playing'] });
    document.addEventListener('visibilitychange', () => void sync(), { signal });
    signal.addEventListener('abort', () => { io.disconnect(); playing.disconnect(); off?.(); });
    this.setAttribute('data-ready', '');
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
  }

  /** Forget what was measured: the settings changed, so the old frames describe something else. */
  reset() {
    this.#times = [];
    this.#total = this.#late = 0;
    this.#draw();
    this.#write();
  }

  /** @param {number} share */
  #at(share) {
    const sorted = [...this.#times].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
  }

  #beat = Infinity;

  /** @param {number} time */
  #add(time) {
    this.#times.push(time);
    this.#total++;
    if (this.#times.length > KEEP) this.#times.shift();
    if (this.#beat === Infinity || this.#total % 30 === 0) this.#beat = Math.min(this.#beat, this.#at(0.1));
    if (time > this.#beat * LATE) this.#late++;
  }

  #write() {
    const set = (/** @type {string} */ key, /** @type {string} */ text) => {
      const out = this.querySelector(`[data-frames="${key}"]`);
      if (out) out.textContent = text;
    };
    const ms = (/** @type {number} */ v) => (v ? `${new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 1 }).format(v)} ms` : '–');
    this.toggleAttribute('data-counted', this.#total > 0);
    set('typical', ms(this.#at(0.5)));
    set('slow', ms(this.#at(0.99)));
    set('late', this.#total ? `${this.#late} / ${this.#total}` : '–');
  }

  #draw() {
    const canvas = this.querySelector('canvas');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    const style = getComputedStyle(this);
    const bar = 2 * dpr;
    const step = 3 * dpr;
    // Four beats high: a missed frame doubles a bar, so it has to be easy to see.
    const top = this.#beat * 4;
    const shown = this.#times.slice(-Math.floor(w / step));
    shown.forEach((time, i) => {
      const tall = Math.max(dpr, Math.min(1, time / top) * h);
      ctx.fillStyle = time > this.#beat * LATE ? style.getPropertyValue('--color-mark') : style.color;
      ctx.fillRect(i * step, h - tall, bar, tall);
    });
  }
}

if (!customElements.get('site-frames')) customElements.define('site-frames', SiteFrames);
