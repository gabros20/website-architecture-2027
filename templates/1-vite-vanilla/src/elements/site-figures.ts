/** What this visit cost, from the browser's own records. Only for the page that explains the template. */
export class SiteFigures extends HTMLElement {
  connectedCallback() {
    // The first paint is recorded a moment after the load event.
    const later = () => setTimeout(() => this.#measure(), 300);
    if (document.readyState === "complete") later();
    else addEventListener("load", later, { once: true });
  }

  #measure() {
    const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const scripts = files.filter((file) => new URL(file.name).pathname.endsWith(".js"));
    const bytes = scripts.reduce((sum, file) => sum + file.encodedBodySize, 0);
    const paint = performance.getEntriesByName("first-contentful-paint")[0];
    const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
    const size = new Intl.NumberFormat(document.documentElement.lang, digits).format(bytes / 1024);
    this.querySelector("[data-show=script]")!.textContent = `${size} KB`;
    if (paint) this.querySelector("[data-show=paint]")!.textContent = `${Math.round(paint.startTime)} ms`;
  }
}

customElements.define("site-figures", SiteFigures);
