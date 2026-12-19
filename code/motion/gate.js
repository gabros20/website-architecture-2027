// @ts-check
/**
 * Motion gate: decides, before the first frame, whether and how this page animates in. One thing animates a
 * page's arrival (docs/research/motion-orchestration.md): the view transition, or the page's entrances after
 * it has finished, never both at once.
 *
 * A classic script with no imports. The layout writes it inline as the first script in <head> (hashed in the
 * CSP, lib/motion-gate.ts); pages without Astro load it with a plain <script src>. Everything before the
 * line that opens the script is stripped when it is inlined.
 *
 * Reads on <html>:  data-arrival-mode="leave-enter" (default) | "crossfade"
 * Sets on <html>:
 *   data-motion          animations allowed; absent under reduced motion, so nothing is ever hidden then
 *   data-arrival         load (fresh visit or reload) | site (a link on this site) | history (back/forward)
 *   data-arrival-static  this arrival shows the page at rest: always for history, and for site in crossfade
 *   data-arrived         the page is shown and any view transition has finished: held entrances start now
 * Exposes window.siteMotion = { arrival, kind, mode, motion } (types: motion/globals.d.ts; read it through
 * motion/arrival.js). A prerendered page is shown only on activation, so it arrives then, not before.
 */
(() => {
  if (window.siteMotion) return;
  const root = document.documentElement;
  /** @type {SiteMotion['mode']} */
  const mode = root.dataset.arrivalMode === 'crossfade' ? 'crossfade' : 'leave-enter';
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** @type {() => void} */
  let resolve = () => {};
  /** @type {Promise<void>} */
  const arrival = new Promise((r) => (resolve = r));

  // How the visitor got here: Navigation API where it exists, the navigation timing entry and referrer otherwise.
  const activation = /** @type {{ activation?: { from: unknown, navigationType: string } } | undefined} */ (
    /** @type {any} */ (window).navigation
  )?.activation;
  const timing = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
  const type = activation?.navigationType ?? timing?.type;
  const fromSite = activation ? !!activation.from : document.referrer.startsWith(location.origin + '/');
  /** @type {SiteMotion['kind']} */
  let kind = type === 'reload' ? 'load' : type === 'traverse' || type === 'back_forward' ? 'history' : fromSite ? 'site' : 'load';

  const api = { arrival, kind, mode, motion };
  window.siteMotion = api;

  const arrived = () => {
    if (root.hasAttribute('data-arrived')) return;
    root.setAttribute('data-arrived', '');
    resolve();
  };
  const classify = () => {
    root.dataset.arrival = kind;
    root.toggleAttribute('data-arrival-static', kind === 'history' || (mode === 'crossfade' && kind === 'site'));
  };

  // A preference change must never restart an entrance already seen.
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
    root.setAttribute('data-arrival-static', '');
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    kind = api.kind = 'history';
    classify();
    arrived();
  });
  if (!motion) return arrived();
  root.setAttribute('data-motion', '');
  classify();

  if ('onpagereveal' in window) {
    // Fires before the first frame of a shown page (for a prerendered page, on activation).
    window.addEventListener('pagereveal', (event) => {
      const transition = /** @type {Event & { viewTransition: ViewTransition | null }} */ (event).viewTransition;
      if (!transition) return arrived();
      if (kind === 'load') {
        kind = api.kind = 'site'; // a cross-document transition only runs between pages of this site
        classify();
      }
      transition.finished.then(arrived, arrived);
    }, { once: true });
  } else {
    arrived(); // no pagereveal, no cross-document transitions: entrances run from the first frame
  }

  // A lost event must never leave entrances held: release 3 s after the page is shown.
  const release = () => setTimeout(arrived, 3000);
  if (/** @type {Document & { prerendering?: boolean }} */ (document).prerendering) {
    document.addEventListener('prerenderingchange', release, { once: true });
  } else {
    release();
  }
})();
