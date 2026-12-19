// @ts-check
/**
 * <site-reveal [data-reveal="rise|fade|scale"]>…</site-reveal>
 *
 * Scroll reveal, once. It never hides anything someone may have seen: after the page has arrived
 * (motion/arrival.js) it checks where it is. On screen or above it: it stays as it is. Entirely below the
 * viewport: it hides there (data-pending) and is revealed the first time it scrolls into view. Content that
 * should animate when the page appears uses data-enter (styles/motion.css), not this element.
 *
 * State for CSS and tests: data-pending (hidden, waiting), data-revealed (done).
 * Dependencies: motion/arrival.js, motion/reduced.js. CSS: elements/site-reveal.css.
 * Reduced motion and no JavaScript: always visible; switching to reduced motion reveals at once.
 */
import { arrival, arrivesAtRest } from '../motion/arrival.js';
import { prefersReducedMotion, onReducedMotionChange } from '../motion/reduced.js';

export class SiteReveal extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;
  /** @type {IntersectionObserver | null} */ #io = null;

  async connectedCallback() {
    if (this.hasAttribute('data-revealed')) return;
    this.#life = new AbortController();
    const { signal } = this.#life;
    await arrival();
    if (signal.aborted) return;
    if (arrivesAtRest() || prefersReducedMotion() || this.getBoundingClientRect().top < innerHeight) return this.#show();

    this.setAttribute('data-pending', '');
    this.#io = new IntersectionObserver(([entry]) => entry.isIntersecting && this.#show(), { rootMargin: '0px 0px -8% 0px' });
    this.#io.observe(this);
    onReducedMotionChange((reduced) => reduced && this.#show(), signal);
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
    this.#io?.disconnect();
    this.#io = null;
  }

  #show() {
    this.#io?.disconnect();
    this.#io = null;
    this.removeAttribute('data-pending');
    this.setAttribute('data-revealed', '');
  }
}

if (!customElements.get('site-reveal')) customElements.define('site-reveal', SiteReveal);
