// @ts-check
/**
 * The table of every file the page has loaded, for a `figures` section with `files: true`. elements/site-meter.js
 * imports this only when the visitor opens the table, so the meter itself stays small; the import shows up in the
 * table it fills, as everything else does. The document comes first, then each file in the order it started.
 */
import * as probe from '../motion/probe.js';

/** @param {Element} root the site-meter @param {Record<string, string>} l its labels @param {(n: number) => string} kb @param {(n: number) => string} num */
export function fill(root, l, kb, num) {
  const body = root.querySelector('[data-live-rows]');
  if (!body) return;
  const html = probe.nav();
  const list = [...(html ? [html] : []), ...probe.resources()];
  body.replaceChildren(...list.map((r) => {
    const s = probe.sizeOf(r);
    const path = probe.pathOf(r.name);
    const tr = document.createElement('tr');
    const cells = [
      r === html ? path : path.split('/').pop() || path,
      r === html ? 'HTML' : l[`kind_${probe.kind(/** @type {PerformanceResourceTiming} */ (r))}`],
      s ? `${kb(s.size)} KB` : l.notReported,
      !s ? '' : s.cached ? l.cache : l.network,
      `${num(Math.max(0, r.startTime - probe.activation()))} ms`,
    ];
    for (const text of cells) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    }
    tr.firstElementChild?.setAttribute('title', path);
    return tr;
  }));
  const count = root.querySelector('[data-live-count]');
  if (count) count.textContent = num(list.length);
}
