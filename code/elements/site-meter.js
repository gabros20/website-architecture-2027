// @ts-check
/**
 * <site-meter>                                 wraps the charts of a `weigh` section; fills this page's row in each
 * <site-meter for="<site-scene id>" data-labels='{…}'>  under a scene: when it loaded, its bill, its frames
 *
 * Prints what motion/probe.js reads from the browser's Performance APIs. Starts after the page has arrived, writes
 * text at most once a second and only while on screen, never animates a number, never rounds in our favour. A value
 * the browser does not report says so in words. Without JavaScript the build values in the markup stay.
 * Labels come from the markup (content/i18n), so this file holds no copy. Not a live region.
 */
import { arrival } from '../motion/arrival.js';
import { prefersReducedMotion } from '../motion/reduced.js';
import * as probe from '../motion/probe.js';

const lang = () => document.documentElement.lang || undefined;
const kb = (/** @type {number} */ n) => new Intl.NumberFormat(lang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n / 1024);
const num = (/** @type {number} */ n, digits = 0) => new Intl.NumberFormat(lang(), { maximumFractionDigits: digits }).format(n);

export class SiteMeter extends HTMLElement {
  /** @type {AbortController | null} */ #life = null;
  #visible = false;
  #last = 0;
  #timer = 0;
  /** @type {number[]} */ #intervals = [];
  /** @type {Record<string, string>} */ #l = {};

  async connectedCallback() {
    const life = (this.#life = new AbortController());
    this.#l = JSON.parse(this.dataset.labels ?? '{}');
    await arrival();
    if (life.signal.aborted) return;
    const seen = new IntersectionObserver(([e]) => { this.#visible = e.isIntersecting; this.#schedule(); });
    seen.observe(this);
    const off = probe.onEntries(() => this.#schedule());
    life.signal.addEventListener('abort', () => { seen.disconnect(); off(); clearTimeout(this.#timer); });
    const scene = this.#scene();
    if (scene) {
      for (const type of ['site-scene:ready', 'site-scene:error']) scene.addEventListener(type, () => this.#schedule(), { signal: life.signal });
      this.#watchFrames(scene, life.signal);
    }
    // Render once before showing: the server's text ("not loaded yet") must never pass for a measurement.
    this.#render();
    this.toggleAttribute('data-live-on', true);
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#life = null;
  }

  /** The scene this meter reports on: `for` names its id, as a label's does. @returns {HTMLElement | null} */
  #scene() {
    const el = document.getElementById(this.getAttribute('for') ?? '');
    return el?.localName === 'site-scene' ? el : null;
  }

  #schedule() {
    if (!this.#visible || this.#timer) return;
    this.#timer = window.setTimeout(() => {
      this.#timer = 0;
      this.#render();
    }, Math.max(0, 1000 - (performance.now() - this.#last)));
  }

  #render() {
    this.#last = performance.now();
    if (this.#scene()) this.#renderScene();
    else this.#renderPage();
  }

  /** A value and its unit go into the row's .num and .unit (or its [data-live-value] as one text). @param {string} key @param {string} value @param {string} [unit] @param {string} [note] */
  #set(key, value, unit = '', note = '') {
    const row = this.querySelector(`[data-live="${key}"]`);
    if (!row) return;
    const n = row.querySelector('.num');
    const u = row.querySelector('.unit');
    if (n && u) { n.textContent = value; u.textContent = unit; }
    else { const v = row.querySelector('[data-live-value]'); if (v) v.textContent = unit ? `${value} ${unit}` : value; }
    const extra = /** @type {HTMLElement | null} */ (row.querySelector('[data-live-note]'));
    if (extra) { extra.textContent = note; extra.hidden = !note; }
  }

  /** How many files, how many from the cache, and where a size came from when the browser hid it. @param {probe.Bytes} b */
  #note(b) {
    const parts = [];
    if (b.files) parts.push(`${num(b.files)} ${b.files === 1 ? this.#l.file : this.#l.files}`);
    if (b.cached) parts.push(`${num(b.cached)} ${this.#l.fromCache}`);
    if (b.built) parts.push(this.#l.sizedFromBuild);
    if (b.unreported) parts.push(`${num(b.unreported)} ${this.#l.unreported}`);
    return parts.join(' · ');
  }

  /** This page's row in each chart (src/components/sections/Weigh.astro, same formats): the measured value, its
   * download time at the chart's speed, and every bar rescaled to the largest row. */
  #renderPage() {
    const m = probe.page();
    for (const chart of /** @type {NodeListOf<HTMLElement>} */ (this.querySelectorAll('[data-chart]'))) {
      const key = chart.dataset.chart;
      const s = chart.dataset.unit === 's';
      const v = key === 'fcp' ? m.fcp / 1000 : (key === 'js' ? m.js : m.total) / 1024;
      const here = /** @type {HTMLElement | null} */ (chart.querySelector('.here'));
      if (!here || !(v > 0)) continue;
      here.dataset.value = String(v);
      if (key === 'js') here.dataset.first = String(m.jsFirst / 1024);
      const out = here.querySelector('[data-v]');
      if (out) out.textContent = s ? `${num(v, 1)} s` : v >= 1000 ? `${num(v / 1000, 1)} MB` : `${num(v, v >= 100 ? 0 : 1)} KB`;
      const t = here.querySelector('[data-t]');
      const secs = (v * 8192) / (Number(chart.dataset.speed) * 1e6);
      if (t && !s) t.textContent = secs < 0.1 ? `< ${num(0.1, 1)} s` : `${num(secs, secs >= 10 ? 0 : 1)} s`;
      const rows = /** @type {HTMLElement[]} */ ([...chart.querySelectorAll('[data-value]')]);
      const max = Math.max(...rows.map((r) => Number(r.dataset.value)));
      const w = (/** @type {number} */ n) => String(n > 0 ? Math.max(0.6, (n / max) * 100) : 0);
      for (const r of rows) {
        r.querySelector('.bar')?.setAttribute('width', w(Number(r.dataset.first ?? r.dataset.value)));
        r.querySelector('.later')?.setAttribute('width', w(Number(r.dataset.value)));
      }
    }
  }

  #renderScene() {
    const scene = /** @type {HTMLElement & { stats?: () => { draws: number } | undefined }} */ (this.#scene());
    if (!scene) return;
    const id = scene.getAttribute('scene') ?? '';
    const { start, code, frame } = probe.scene(id);
    if (!frame) {
      const state = scene.dataset.state === 'error' ? this.#l.noWebgl
        : scene.getAttribute('load') !== 'interaction' && prefersReducedMotion() ? this.#l.reduced : this.#l.notLoaded;
      this.#set('loaded', state);
      return;
    }
    const after = (start.startTime - probe.fcp()) / 1000;
    this.#set('loaded', `${num(after, 1)} s ${this.#l.afterPaint}`, '', /** @type {any} */ (start).detail?.trigger === 'interaction' ? this.#l.onPress : this.#l.near);
    const files = probe.resources(start.startTime, frame.startTime).filter((r) => !/\.(css|woff2?)$/.test(r.name.split('?')[0]) && r.initiatorType !== 'img');
    const b = probe.bytes(files);
    // Files the scene shares with one that loaded earlier are not fetched again: then there is nothing new to count.
    this.#set('code', b.files ? `${kb(b.size)} KB` : this.#l.already, '', this.#note(b));
    if (code) this.#set('first', `${num(frame.startTime - code.startTime)} ms`);
    const longest = probe.longestBetween(start.startTime, frame.startTime);
    this.#set('longest', Number.isNaN(longest) ? this.#l.notReported : `${num(longest)} ms`);
    const stats = scene.stats?.();
    if (stats) this.#set('frames', num(stats.draws), '', this.#l.framesNote);
    else if (!scene.hasAttribute('data-playing')) this.#set('frames', this.#l.paused);
    else if (this.#intervals.length) {
      const sorted = [...this.#intervals].sort((a, b) => a - b);
      this.#set('frames', `${num(sorted[Math.floor(sorted.length * 0.95)] ?? 0, 1)} ms`, '', `${sorted.filter((d) => d > 50).length} × > 50 ms`);
    }
  }

  /** Frame intervals on the shared ticker, only while the scene plays; the last five seconds are kept. @param {HTMLElement} scene @param {AbortSignal} signal */
  #watchFrames(scene, signal) {
    /** @type {(() => void) | null} */ let stop = null;
    let prev = 0;
    const sync = async () => {
      // A scene with its own counter (stats) draws only on change: intervals would describe the page, not it.
      if (scene.hasAttribute('data-playing') && !stop && !(/** @type {any} */ (scene).stats?.())) {
        const { ticker } = await import('../motion/ticker.js');
        if (signal.aborted || stop) return;
        prev = 0;
        stop = ticker.add(() => {
          const now = performance.now();
          if (prev) this.#intervals.push(now - prev);
          prev = now;
          if (this.#intervals.length > 300) this.#intervals.shift();
          this.#schedule();
        });
      } else if (!scene.hasAttribute('data-playing') && stop) { stop(); stop = null; this.#schedule(); }
    };
    const watch = new MutationObserver(sync);
    watch.observe(scene, { attributes: true, attributeFilter: ['data-playing'] });
    signal.addEventListener('abort', () => { watch.disconnect(); stop?.(); });
  }
}

if (!customElements.get('site-meter')) customElements.define('site-meter', SiteMeter);
