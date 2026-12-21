// Generates the sizing benchmark pages: one long marketing page (about 1,200 elements), built
// seven ways that differ only in how the size tokens are computed. Every page uses the same
// consumer CSS (`.h1 { font-size: var(--t-h1) }` …), so a difference in cost is the token
// strategy's alone. Output: out/<variant>.html, out/runner.html, out/fallback.html.
//
//   node tests/bench/sizing/gen.mjs
//
// Design frames: desktop 1680×1050 (a common agency Figma frame), phone 390.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
mkdirSync(out, { recursive: true });

export const FRAME = { desktop: 1680, desktopH: 1050, phone: 390, rangeMin: 360 };

// role: [desktop px as drawn, phone px as drawn, kind]
export const ROLES = {
  h1: [96, 44, 'display'],
  h2: [64, 34, 'display'],
  h3: [28, 22, 'copy'],
  lede: [22, 18, 'copy'],
  body: [18, 16, 'copy'],
  eyebrow: [14, 12, 'copy'],
  btn: [16, 15, 'copy'],
  secpad: [160, 72, 'space'],
  wrappad: [80, 20, 'space'],
  gap: [32, 16, 'space'],
  cardpad: [32, 20, 'space'],
  stack: [24, 14, 'space'],
  stack2: [16, 10, 'space'],
  ax: [40, 24, 'space'],
};

const r = (n) => +n.toFixed(4);
const rem = (px) => `${r(px / 16)}rem`;
// Damping: how much of a size follows the window (1 = all of it). The rest is rem, so it follows
// the reader's default font size and browser zoom.
const DAMP = { desktop: { display: 0.62, copy: 0.33, space: 1 }, phone: { display: 0.85, copy: 0.6, space: 1 } };

const tokens = (fn) => Object.entries(ROLES).map(([k, v]) => `  --t-${k}: ${fn(k, ...v)};`).join('\n');

// 1. static: rem steps at Tailwind-like breakpoints (Catalyst style). No viewport units at all.
function staticCss() {
  const at = (t) => (k, d, p) => rem(Math.round((p + (d - p) * t) / 2) * 2);
  return `:root {\n${tokens(at(0))}\n}
@media (min-width: 640px) { :root {\n${tokens(at(0.4))}\n} }
@media (min-width: 1024px) { :root {\n${tokens(at(0.75))}\n} }
@media (min-width: 1280px) { :root {\n${tokens(at(1))}\n} }`;
}

// 2. range: the starter today (scripts/tokens.ts): Utopia clamp(min, rem + vw, max), here between
// 360 and the 1680 frame so it reaches the drawn size at the frame.
function rangeClamp(lo, hi, vmin = FRAME.rangeMin, vmax = FRAME.desktop) {
  const slope = (hi - lo) / (vmax - vmin);
  const intercept = lo - slope * vmin;
  return `clamp(${rem(lo)}, ${rem(intercept)} + ${r(slope * 100)}vw, ${rem(hi)})`;
}
const rangeTokens = () => `:root {\n${tokens((k, d, p) => rangeClamp(Math.min(d, p), d))}\n}`;
const REGISTER = Object.keys(ROLES).map((k) => `@property --t-${k} { syntax: '<length>'; inherits: true; initial-value: 0px; }`).join('\n');
const rangeRegCss = () => `${REGISTER}\n${rangeTokens()}`;

// 5. frame: the candidate. Proportional to the design frame per band, pixel-exact at the frame
// width; type keeps a rem share (damping) so it honours font-size settings and zooms partly.
function frameValue(px, frame, d, unit = 'vw') {
  if (d === 1) return `${r((px * 100) / frame)}${unit}`;
  return `calc(${rem(px * (1 - d))} + ${r((px * d * 100) / frame)}${unit})`;
}
function frameCss(unit = 'vw', scope = ':root', band = (q, body) => `@media (min-width: ${q}px) { ${scope} {\n${body}\n} }`) {
  const phone = tokens((k, d, p, kind) => `clamp(${rem(p * 0.82)}, ${frameValue(p, FRAME.phone, DAMP.phone[kind], unit)}, ${rem(p * 1.3)})`);
  // Damping only below the frame: above it max() picks the proportional size, so every length
  // shares one factor and lines break as drawn.
  const desk = tokens((k, d, p, kind) => DAMP.desktop[kind] === 1
    ? frameValue(d, FRAME.desktop, 1, unit)
    : `max(${frameValue(d, FRAME.desktop, 1, unit)}, ${frameValue(d, FRAME.desktop, DAMP.desktop[kind], unit)})`);
  return `${scope} {\n${phone}\n}\n${band(1024, desk)}`;
}

// 6. fluid: the fluid-design skill's own generated CSS stack (vendor/fluid.css, 2.1.1), spent
// the way its docs say: calc(N * var(--fluid-*)), the drawn number per band.
function fluidCss() {
  const unit = { display: '--fluid-display', copy: '--fluid-copy', space: '--fluid' };
  const t = (i) => tokens((k, ...v) => `calc(${v[i]} * var(${unit[v[2]]}))`);
  return `@import './vendor/fluid.css';
:root { --fluid-desktop-base-width: ${FRAME.desktop}; --fluid-desktop-base-height: ${FRAME.desktopH}; }
:root {\n${t(1)}\n}
@media (min-width: 1024px) { :root {\n${t(0)}\n} }`;
}

const CONSUMERS = `
*, *::before, *::after { box-sizing: border-box; margin: 0; }
body { font-family: Georgia, serif; line-height: 1.5; color: #111; background: #fff; }
.wrap { padding: var(--t-secpad) var(--t-wrappad); display: grid; gap: var(--t-stack); }
.h1 { font-size: var(--t-h1); line-height: 1.05; }
.h2 { font-size: var(--t-h2); line-height: 1.1; }
.h3 { font-size: var(--t-h3); line-height: 1.2; }
.lede { font-size: var(--t-lede); max-width: 60ch; }
.body { font-size: var(--t-body); }
.eyebrow { font-size: var(--t-eyebrow); letter-spacing: 0.08em; text-transform: uppercase; }
.grid { display: grid; gap: var(--t-gap); grid-template-columns: 1fr; }
.card { padding: var(--t-cardpad); display: grid; gap: var(--t-stack2); border: 1px solid #ccc; }
.btn { font-size: var(--t-btn); padding: calc(var(--t-btn) * 0.75) calc(var(--t-btn) * 1.5); justify-self: start; border: 1px solid; }
.anim .card { animation: drift 4s linear infinite both paused; }
.anim .h3 { animation: grow 4s linear infinite both paused; }
@keyframes drift { to { translate: var(--t-ax) 0; } }
@keyframes grow { to { font-size: calc(var(--t-h3) * 1.25); } }
.sda .h2 { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% cover 40%; }
@keyframes rise { from { translate: 0 var(--t-ax); opacity: 0; } }
`;
const MEDIA_GRID = `
@media (min-width: 640px) { .grid { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1024px) { .grid { grid-template-columns: repeat(3, 1fr); } }`;
const CQ_GRID = `
.sec { container-type: inline-size; }
.card { container-type: inline-size; }
@container (min-width: 40rem) { .grid { grid-template-columns: repeat(2, 1fr); } }
@container (min-width: 64rem) { .grid { grid-template-columns: repeat(3, 1fr); } }
@container (min-width: 20rem) { .card .btn { justify-self: end; } }`;

export const VARIANTS = {
  static: { css: staticCss() + MEDIA_GRID, note: 'rem steps at 640/1024/1280 (Tailwind, Catalyst)' },
  range: { css: rangeTokens() + MEDIA_GRID, note: 'starter today: clamp(rem, rem + vw, rem), 360–1680' },
  'range-cq': { css: rangeTokens() + CQ_GRID, note: 'range + container queries (280 containers)' },
  'range-reg': { css: rangeRegCss() + MEDIA_GRID, note: 'range, tokens registered with @property <length>' },
  frame: { css: frameCss() + MEDIA_GRID, note: 'candidate: proportional to the frame, rem share in type' },
  'frame-reg': { css: `${REGISTER}\n${frameCss()}` + MEDIA_GRID, note: 'frame, tokens registered with @property <length>' },
  fluid: { css: fluidCss() + MEDIA_GRID, note: 'fluid-design 2.1.1 css stack, calc(N * var(--fluid-*))' },
  cqi: {
    css: `.sec { container: sec / inline-size; }\n` +
      frameCss('cqi', '.sec > .wrap', (q, body) => `@container sec (min-width: ${q}px) { .sec > .wrap {\n${body}\n} }`) +
      `\n@container sec (min-width: 640px) { .grid { grid-template-columns: repeat(2, 1fr); } }\n@container sec (min-width: 1024px) { .grid { grid-template-columns: repeat(3, 1fr); } }`,
    note: 'frame maths in container units (cqi), sections are containers',
  },
};

// Deterministic copy, so every variant lays out the same text.
const WORDS = 'studio craft motion type grid light paper signal render frame scale rhythm measure column quiet bold story client brand system detail texture colour space poster-wall'.split(' ');
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const words = (n) => Array.from({ length: n }, () => WORDS[Math.floor(rand() * WORDS.length)]).join(' ');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function body() {
  let html = `<section class="sec hero"><div class="wrap"><p class="eyebrow">Paperweight studio</p><h1 class="h1">${cap(words(7))}</h1><p class="lede">${cap(words(28))}.</p></div></section>\n`;
  for (let s = 0; s < 40; s++) {
    html += `<section class="sec"><div class="wrap"><p class="eyebrow">Section ${s + 1}</p><h2 class="h2">${cap(words(6))}</h2><p class="lede">${cap(words(30))}.</p><div class="grid">`;
    for (let c = 0; c < 6; c++) html += `<article class="card"><h3 class="h3">${cap(words(3))}</h3><p class="body">${cap(words(24))}.</p><a class="btn" href="#">Read more</a></article>`;
    html += `</div></div></section>\n`;
  }
  return html;
}

const page = (name, css) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>sizing: ${name}</title><style>
${css}
${CONSUMERS}
</style></head><body>
${body()}
</body></html>`;

for (const [name, v] of Object.entries(VARIANTS)) {
  seed = 7;
  // The fluid variant @imports vendor/fluid.css; inline it so every page is one request. Its
  // base.css (reset, overflow guard, focus) is left out: it sizes nothing.
  let css = v.css;
  if (css.includes("@import './vendor/fluid.css';")) {
    const fluid = readFileSync(join(here, 'vendor/fluid.css'), 'utf8').replace(/@import '\.\/base\.css' layer\(base\);/, '');
    css = css.replace("@import './vendor/fluid.css';", fluid);
  }
  writeFileSync(join(out, `${name}.html`), page(name, css));
}
writeFileSync(join(out, 'variants.json'), JSON.stringify(Object.fromEntries(Object.entries(VARIANTS).map(([k, v]) => [k, v.note])), null, 2));
console.log(`wrote ${Object.keys(VARIANTS).length} variants to ${out}`);
