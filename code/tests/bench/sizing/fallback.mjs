// What an older browser does with sizing CSS it does not understand. An unknown unit or
// at-rule here (`zvh`, `zqi`, `@container-x`) stands in for a feature an older engine lacks:
// the CSS error-handling rules are the same, so every engine today shows what an old one does.
//
//   node tests/bench/sizing/fallback.mjs
import { pathToFileURL } from 'node:url';

const pw = await import(process.env.PW ? pathToFileURL(process.env.PW).href : '@playwright/test');

const CASES = [
  ['A', 'direct value, earlier declaration as fallback',
    '.A { font-size: 3rem; font-size: clamp(2rem, 1rem + 4zvw, 4rem); }'],
  ['B', 'same value through a token (custom property)',
    ':root { --B: clamp(2rem, 1rem + 4zvw, 4rem); } .B { font-size: 3rem; font-size: var(--B); }'],
  ['C', 'token with a var() fallback',
    ':root { --C: clamp(2rem, 1rem + 4zvw, 4rem); } .C { font-size: var(--C, 3rem); }'],
  ['D', 'token, safe value first, new one behind @supports',
    ':root { --D: 3rem; } @supports (width: 1zvw) { :root { --D: clamp(2rem, 1rem + 4zvw, 4rem); } } .D { font-size: var(--D); }'],
  ['E', 'fluid unit spent on padding, width and type',
    ':root { --u: min(100zvh / 900, 100vw / 1440); } .E { padding: calc(24 * var(--u)); width: calc(300 * var(--u)); font-size: calc(48 * var(--u)); }'],
  ['F', 'grid switch inside an unsupported @container',
    '.F { display: grid; grid-template-columns: 1fr; } @container-x (min-width: 1px) { .F { grid-template-columns: 1fr 1fr; } }'],
  ['G', 'container unit, direct with fallback',
    '.G { font-size: 3rem; font-size: clamp(2rem, 5zqi, 4rem); }'],
];

const html = `<!doctype html><style>
body { font-size: 16px; }
${CASES.map((c) => c[2]).join('\n')}
</style><body>${CASES.map(([id]) => `<div class="${id}">${id}</div>`).join('')}`;

const rows = {};
for (const type of [pw.chromium, pw.webkit, pw.firefox]) {
  const browser = await type.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(html);
  const got = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
    const s = getComputedStyle(document.querySelector(`.${id}`));
    return [id, id === 'E' ? `font ${s.fontSize}, padding ${s.paddingTop}, width ${s.width}` : id === 'F' ? `columns: ${s.gridTemplateColumns}` : `font ${s.fontSize}`];
  })), CASES.map((c) => c[0]));
  for (const [id, label] of CASES) (rows[`${id}: ${label}`] ??= {})[type.name()] = got[id];
  await browser.close();
}
console.log('Older-browser fallback (48px = the intended fallback held; 16px = fell to the inherited size)');
console.table(rows);
