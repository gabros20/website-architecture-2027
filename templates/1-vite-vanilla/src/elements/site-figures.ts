/** What this visit cost, from the browser's own records. Only for the page that explains the template. */
export class SiteFigures extends HTMLElement {
  connectedCallback() {
    if (document.readyState === "complete") this.#weigh();
    else addEventListener("load", () => this.#weigh(), { once: true });
    // The first paint is recorded when the browser has time for it, and on a busy computer that is after the load event.
    new PerformanceObserver((list) => {
      const paint = list.getEntriesByName("first-contentful-paint")[0];
      if (paint) this.querySelector("[data-show=paint]")!.textContent = `${Math.round(paint.startTime)} ms`;
    }).observe({ type: "paint", buffered: true });
  }

  #weigh() {
    const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const scripts = files.filter((file) => new URL(file.name).pathname.endsWith(".js"));
    const bytes = scripts.reduce((sum, file) => sum + file.encodedBodySize, 0);
    const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
    const size = new Intl.NumberFormat(document.documentElement.lang, digits).format(bytes / 1024);
    this.querySelector("[data-show=script]")!.textContent = `${size} KB`;
  }
}

customElements.define("site-figures", SiteFigures);
