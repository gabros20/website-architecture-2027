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
let lcp = NaN;
/** @type {PerformanceEntry[]} */
const frames = [];
const supported = (/** @type {string} */ t) => PerformanceObserver.supportedEntryTypes?.includes(t);
const framesReported = supported('long-animation-frame') || supported('longtask');
// 0 until a long frame arrives; NaN where the browser reports none (Firefox and Safari today).
let longest = framesReported ? 0 : NaN;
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
    else if (e.entryType === 'largest-contentful-paint') lcp = e.startTime;
    else if (e.entryType === 'long-animation-frame' || e.entryType === 'longtask') {
      frames.push(e);
      if (e.duration > longest) longest = e.duration;
    }
  }
  for (const fn of listeners) fn();
});
for (const type of ['resource', 'paint', 'mark', 'measure', 'first-input', 'largest-contentful-paint', supported('long-animation-frame') ? 'long-animation-frame' : 'longtask']) {
  if (supported(type)) observer.observe({ type, buffered: true });
}

/** Called (at most as often as entries arrive) when anything new is measured. @param {() => void} fn */
export const onEntries = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const nav = () => /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
/** Prerendered pages count from activation, as the browser's own metrics do. */
export const activation = () => /** @type {any} */ (nav())?.activationStart ?? 0;

const sameOrigin = (/** @type {string} */ url) => url.startsWith(location.origin);
export const pathOf = (/** @type {string} */ url) => url.split(/[?#]/)[0].replace(location.origin, '');

/** Ask for the build's size list once, the first time a same-origin file comes without sizes. */
function askBuilt() {
  if (builtAsked) return;
  builtAsked = true;
  fetch(SIZES).then((r) => (r.ok ? r.json() : null)).then((j) => { built = j; for (const fn of listeners) fn(); }, () => {});
}

/** One file's size and where it came from. @param {PerformanceResourceTiming | PerformanceNavigationTiming} r */
export function sizeOf(r) {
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

export const kind = (/** @type {PerformanceResourceTiming} */ r) => {
  const path = r.name.split(/[?#]/)[0];
  if (/\.m?js$/.test(path)) return 'js';
  if (/\.css$/.test(path)) return 'css';
  if (/\.woff2?$/.test(path)) return 'font';
  if (r.initiatorType === 'img' || /\.(avif|webp|jpe?g|png|gif|svg)$/.test(path)) return 'img';
  return 'other';
};

/** @param {number} [from] @param {number} [to] @returns {PerformanceResourceTiming[]} */
export const resources = (from = 0, to = Infinity) =>
  /** @type {PerformanceResourceTiming[]} */ (performance.getEntriesByType('resource'))
    .filter((r) => r.startTime >= from && r.startTime <= to && pathOf(r.name) !== SIZES);

export const fcp = () => {
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  return paint ? Math.max(0, paint.startTime - activation()) : NaN;
};

/** One measurement of the whole page. Values are bytes, milliseconds or counts; NaN means "not reported". */
export function page() {
  const all = resources();
  const of = (/** @type {string} */ k) => all.filter((r) => kind(r) === k);
  const js = of('js');
  const html = nav();
  return {
    'page.html': bytes(html ? [html] : []),
    'page.js.initial': bytes(js.filter((r) => r.startTime < firstInput)),
    'page.js.later': bytes(js.filter((r) => r.startTime >= firstInput)),
    'page.css': bytes(of('css')),
    'page.img': bytes(of('img')),
    'page.font': bytes(of('font')),
    'page.total': bytes([...(html ? [html] : []), ...all]),
    'page.requests': all.length + 1,
    'paint.fcp': fcp(),
    'paint.lcp': supported('largest-contentful-paint') ? lcp - activation() : NaN,
    'scenes.count': scenes(),
    'frames.longest': longest,
  };
}

/** Scenes loaded on this page: id and seconds after first paint, in load order. */
export const scenes = () => performance.getEntriesByName('site-scene:load', 'measure')
  .map((m) => ({ id: /** @type {any} */ (m).detail?.id ?? '', at: (m.startTime - activation() - fcp()) / 1000 }));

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
