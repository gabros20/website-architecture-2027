// @ts-check
/**
 * What this page has cost so far, read from the browser's own Performance APIs. Nothing leaves the page: no
 * storage, no beacon, no request. elements/site-meter.js renders it.
 *
 * A file's size is its compressed body (`encodedBodySize`), the same whether it came over the network or from the
 * cache, so a repeat visit shows what the page loaded, not 0. `transferSize` 0 marks a cache hit. Safari reports 0
 * for both on cache hits; those files are sized from the build's list (`/meter-sizes.json`, written by
 * scripts/meter-sizes.ts), fetched only when needed and left out of the counts. A file sized by neither (another
 * origin without Timing-Allow-Origin) is counted as unreported. Nothing is rounded here; the meter formats.
 */

/** @typedef {{ size: number, files: number, cached: number, built: number, unreported: number }} Bytes */

const SIZES = '/meter-sizes.json';
/** @type {Record<string, number> | null} */
let built = null;
let builtAsked = false;

let firstInput = Infinity;
/** @type {PerformanceEntry[]} */
const frames = [];
const supported = (/** @type {string} */ t) => PerformanceObserver.supportedEntryTypes?.includes(t);
// NaN where the browser reports no long frames (Firefox and Safari today).
const framesReported = supported('long-animation-frame') || supported('longtask');
/** @type {Set<() => void>} */
const listeners = new Set();

// The split between the page's own JavaScript and what sections load: the earliest of the first input (buffered,
// so it is known even if it came before this module), the first scroll from now on, and the first scene start
// (the `site-scene:start` mark). The build draws the same line: dynamic imports are `jsLater`.
const touched = (/** @type {number} */ t) => { if (t < firstInput) firstInput = t; };
addEventListener('scroll', () => touched(performance.now()), { once: true, passive: true });
const observer = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.entryType === 'first-input' || (e.entryType === 'mark' && e.name === 'site-scene:start')) touched(e.startTime);
    else if (e.entryType === 'long-animation-frame' || e.entryType === 'longtask') frames.push(e);
  }
  for (const fn of listeners) fn();
});
for (const type of ['resource', 'paint', 'mark', 'measure', 'first-input', supported('long-animation-frame') ? 'long-animation-frame' : 'longtask']) {
  if (supported(type)) observer.observe({ type, buffered: true });
}

/** Called (at most as often as entries arrive) when anything new is measured. @param {() => void} fn */
export const onEntries = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const nav = () => /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
/** Prerendered pages count from activation, as the browser's own metrics do. */
export const activation = () => /** @type {any} */ (nav())?.activationStart ?? 0;

const sameOrigin = (/** @type {string} */ url) => url.startsWith(location.origin);
const pathOf = (/** @type {string} */ url) => url.split(/[?#]/)[0].replace(location.origin, '');

/** Ask for the build's size list once, the first time a same-origin file comes without sizes. */
function askBuilt() {
  if (builtAsked) return;
  builtAsked = true;
  fetch(SIZES).then((r) => (r.ok ? r.json() : null)).then((j) => { built = j; for (const fn of listeners) fn(); }, () => {});
}

/** One file's size and where it came from. @param {PerformanceResourceTiming | PerformanceNavigationTiming} r */
function sizeOf(r) {
  if (r.encodedBodySize) return { size: r.encodedBodySize, cached: r.transferSize === 0, built: false };
  if (r.transferSize) return { size: r.transferSize, cached: false, built: false };
  if (!sameOrigin(r.name)) return null;
  askBuilt();
  const fromBuild = built?.[pathOf(r.name)];
  return fromBuild === undefined ? null : { size: fromBuild, cached: true, built: true };
}

/** @param {(PerformanceResourceTiming | PerformanceNavigationTiming)[]} list @returns {Bytes} */
export function bytes(list) {
  const b = { size: 0, files: 0, cached: 0, built: 0, unreported: 0 };
  for (const r of list) {
    const s = sizeOf(r);
    if (!s) { b.unreported++; continue; }
    b.size += s.size;
    b.files++;
    if (s.cached) b.cached++;
    if (s.built) b.built++;
  }
  return b;
}

/** @param {number} [from] @param {number} [to] @returns {PerformanceResourceTiming[]} */
export const resources = (from = 0, to = Infinity) =>
  /** @type {PerformanceResourceTiming[]} */ (performance.getEntriesByType('resource'))
    .filter((r) => r.startTime >= from && r.startTime <= to && pathOf(r.name) !== SIZES);

export const fcp = () => {
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  return paint ? Math.max(0, paint.startTime - activation()) : NaN;
};

/** The whole page so far, in bytes and milliseconds: its JavaScript (and the part fetched before the first input),
 * every file including the document, and first paint (NaN where not reported). */
export function page() {
  const all = resources();
  const js = all.filter((r) => /\.m?js$/.test(pathOf(r.name)));
  const html = nav();
  return {
    js: bytes(js).size,
    jsFirst: bytes(js.filter((r) => r.startTime < firstInput)).size,
    total: bytes([...(html ? [html] : []), ...all]).size,
    fcp: fcp(),
  };
}

/** The marks one scene wrote (site-scene.js): start, code, frame. @param {string} id */
export function scene(id) {
  /** @type {Record<string, PerformanceMark>} */
  const marks = {};
  for (const name of ['start', 'code', 'frame']) {
    const m = /** @type {PerformanceMark[]} */ (performance.getEntriesByName(`site-scene:${name}`, 'mark')).findLast((e) => e.detail?.id === id);
    if (m) marks[name] = m;
  }
  return marks;
}

/** The longest frame between two times, or NaN where the browser reports no long frames. @param {number} from @param {number} to */
export const longestBetween = (from, to) => frames.reduce((max, f) => (f.startTime >= from && f.startTime <= to && f.duration > max ? f.duration : max), framesReported ? 0 : NaN);
