// @ts-check
/**
 * The page's arrival, for elements and choreography: anything that animates in or starts playing because the
 * page appeared awaits `arrival()` first. It resolves once the page is shown and any view transition has
 * finished (motion/gate.js), so nothing animates underneath a transition or on a prerendered page nobody
 * sees yet. Pages without the gate (the kit without Astro) resolve at once, after prerender activation.
 */

/** @type {Promise<void> | null} */
let fallback = null;

/** @returns {Promise<void>} */
export function arrival() {
  if (window.siteMotion) return window.siteMotion.arrival;
  fallback ??= /** @type {Document & { prerendering?: boolean }} */ (document).prerendering
    ? new Promise((resolve) => document.addEventListener('prerenderingchange', () => resolve(), { once: true }))
    : Promise.resolve();
  return fallback;
}

/**
 * True when this arrival shows the page at rest (back/forward, or a link on this site in crossfade mode):
 * choreography that plays "because the page appeared" should jump to its end state.
 */
export function arrivesAtRest() {
  return document.documentElement.hasAttribute('data-arrival-static');
}
