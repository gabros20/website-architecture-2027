// @ts-check
/**
 * <site-marquee [data-reverse] [data-speed="80"]>
 *   <ul data-marquee-row>…</ul> <ul data-marquee-row aria-hidden="true">…same items…</ul>
 * </site-marquee>
 *
 * A line that runs sideways on its own and runs further while the page scrolls past it. Every item moves by
 * itself (small layers: Safari leaves very wide moving layers partly unpainted), by the width of one row, which is
 * measured here and kept current by a ResizeObserver: --marquee-shift (px) and --marquee-duration (data-speed px/s).
 * The scroll boost is CSS (elements/site-marquee.css): a view-timeline animation added on top of the loop, so no
 * script runs while scrolling. The loop runs only while on screen (data-running).
 * Reduced motion or no JavaScript: the first row stands still.
 */
export class SiteMarquee extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;

  connectedCallback() {
    const row = /** @type {HTMLElement | null} */ (this.querySelector(':scope > [data-marquee-row]'));
    if (!row) return;
    this.#life = new AbortController();
    const { signal } = this.#life;
    const speed = Number(this.dataset.speed) || 80;
    const measure = () => {
      if (signal.aborted) return;
      const width = row.getBoundingClientRect().width;
      this.style.setProperty('--marquee-shift', `${width.toFixed(2)}px`);
      this.style.setProperty('--marquee-duration', `${(width / speed).toFixed(2)}s`);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    const io = new IntersectionObserver(([entry]) => this.toggleAttribute('data-running', entry.isIntersecting));
    io.observe(this);
    document.fonts.ready.then(measure);
    signal.addEventListener('abort', () => {
      ro.disconnect();
      io.disconnect();
      this.removeAttribute('data-ready');
      this.removeAttribute('data-running');
    });
    measure();
    this.setAttribute('data-ready', '');
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
  }
}

if (!customElements.get('site-marquee')) customElements.define('site-marquee', SiteMarquee);
