// Measures the main-thread cost of each sizing variant in Chromium, WebKit and Firefox.
// Each variant loads in an iframe (its viewport), and every test forces style and layout
// synchronously and times whole loops (cross-origin isolated, so timers are fine-grained):
//
//   first   full style + layout of the page (display: none → visible), 15 times
//   width   desktop window resize, 1024 → 1920 at 900 tall, 21 steps
//   height  desktop window resize, 700 → 1200 at 1440 wide, 21 steps
//   phone   phone/tablet window resize, 360 → 1016, 21 steps
//   anim    sampling 240 transform + 240 font-size animations whose keyframes use the
//           variant's tokens, 60 steps (the per-frame cost of main-thread animation)
//
// Chromium also reports style vs layout time from the DevTools protocol, and how many style
// recalculations a scroll causes (should be none for every variant).
//
//   node tests/bench/sizing/gen.mjs && node tests/bench/sizing/measure.mjs [trials=5]
//   PW=/path/to/playwright-core node …  to use another Playwright (browsers must be installed)
import { createServer } from 'node:http';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
const pw = await import(process.env.PW ? pathToFileURL(process.env.PW).href : '@playwright/test');
const TRIALS = +(process.argv[2] ?? 5);
const variants = Object.keys(JSON.parse(readFileSync(join(out, 'variants.json'), 'utf8')));

const server = createServer((req, res) => {
  const file = join(out, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(out) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, {
    'content-type': extname(file) === '.html' ? 'text/html; charset=utf-8' : 'application/json',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-embedder-policy': 'require-corp',
    'cross-origin-resource-policy': 'same-origin',
  });
  res.end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const origin = `http://127.0.0.1:${server.address().port}`;
writeFileSync(join(out, 'runner.html'), '<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="f" style="border:0;display:block"></iframe>');

const steps = (a, b, n = 21) => Array.from({ length: n }, (_, i) => Math.round(a + ((b - a) * i) / (n - 1)));

// Runs inside runner.html.
async function load(variant) {
  const f = document.getElementById('f');
  f.style.width = '1440px';
  f.style.height = '900px';
  await new Promise((ok) => { f.onload = ok; f.src = `${variant}.html?${Math.random()}`; });
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  return { isolated: crossOriginIsolated, w: f.contentWindow.innerWidth };
}
function run({ test, widths, heights }) {
  const f = document.getElementById('f');
  const doc = f.contentDocument;
  const win = f.contentWindow;
  const last = doc.querySelector('section:last-child .btn');
  const flush = () => last.getBoundingClientRect().top + doc.documentElement.offsetHeight;
  const now = () => performance.now();
  if (test === 'first') {
    const n = 15;
    let total = 0;
    for (let i = 0; i < n; i++) {
      doc.documentElement.style.display = 'none';
      flush();
      const t = now();
      doc.documentElement.style.display = '';
      flush();
      total += now() - t;
    }
    return { ms: total / n };
  }
  if (test === 'anim') {
    doc.documentElement.classList.add('anim');
    flush();
    const anims = doc.getAnimations();
    const h3 = doc.querySelector('.h3');
    const n = 60;
    let total = 0;
    for (let i = 1; i <= n; i++) {
      for (const a of anims) a.currentTime = (i / n) * 3999;
      const t = now();
      void getComputedStyle(h3).fontSize;
      flush();
      total += now() - t;
    }
    const sample = getComputedStyle(h3).fontSize;
    doc.documentElement.classList.remove('anim');
    flush();
    return { ms: total / n, count: anims.length, sample };
  }
  // Resize sweeps. The iframe's size is its document's viewport.
  let total = 0;
  const seen = [];
  const sizes = widths.map((w, i) => [w, heights[i]]);
  for (const [w, h] of sizes) {
    // Timed from the size change: WebKit lays the child document out during the parent's
    // layout, Chromium and Firefox when the child is asked. The parent holds one iframe.
    const t = now();
    f.style.width = `${w}px`;
    f.style.height = `${h}px`;
    void f.offsetWidth;
    flush();
    total += now() - t;
    seen.push(win.innerWidth === w && win.innerHeight === h);
  }
  const ok = seen.every(Boolean);
  f.style.width = '1440px';
  f.style.height = '900px';
  void f.offsetWidth;
  flush();
  return { ms: total / sizes.length, ok, h1: getComputedStyle(doc.querySelector('.h1')).fontSize };
}

const TESTS = {
  first: {},
  width: { widths: steps(1024, 1920), heights: steps(900, 900) },
  height: { widths: steps(1440, 1440), heights: steps(700, 1200) },
  phone: { widths: steps(360, 1016), heights: steps(800, 800) },
  anim: {},
};

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const results = {};
for (const type of [pw.chromium, pw.webkit, pw.firefox]) {
  const browser = await type.launch();
  const engine = `${type.name()} ${browser.version()}`;
  const page = await browser.newPage({ viewport: { width: 2000, height: 1300 } });
  await page.goto(`${origin}/runner.html`);
  const acc = {};
  for (let trial = 0; trial <= TRIALS; trial++) {
    const order = [...variants].sort(() => Math.random() - 0.5);
    for (const v of order) {
      const info = await page.evaluate(load, v);
      if (!info.isolated) throw new Error(`${engine}: not cross-origin isolated, timers are coarse`);
      for (const [test, args] of Object.entries(TESTS)) {
        const res = await page.evaluate(run, { test, ...args });
        if (res.ok === false) throw new Error(`${engine} ${v} ${test}: the iframe viewport did not take the size`);
        if (trial === 0) continue; // warm-up
        ((acc[v] ??= {})[test] ??= []).push(res.ms);
      }
    }
  }
  results[engine] = Object.fromEntries(Object.entries(acc).map(([v, t]) => [v, Object.fromEntries(Object.entries(t).map(([k, xs]) => [k, +median(xs).toFixed(2)]))]));
  console.log(`\n${engine} — median ms per step (${TRIALS} trials)`);
  console.table(results[engine]);

  if (type === pw.chromium) results[`${engine} (DevTools)`] = await devtools(browser);
  await browser.close();
}

// Chromium only: split style from layout on the width sweep, and count style recalculations
// during a scroll with scroll-driven animations on (top-level page, not the iframe).
async function devtools(browser) {
  const res = {};
  for (const v of variants) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.goto(`${origin}/${v}.html`);
    const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    const flush = () => page.evaluate(() => document.querySelector('section:last-child .btn').getBoundingClientRect().top);
    await flush();
    let a = await metric();
    for (const w of TESTS.width.widths) { await page.setViewportSize({ width: w, height: 900 }); await flush(); }
    let b = await metric();
    const n = TESTS.width.widths.length;
    const row = {
      'style ms/step': +(((b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000) / n).toFixed(2),
      'layout ms/step': +(((b.LayoutDuration - a.LayoutDuration) * 1000) / n).toFixed(2),
    };
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => document.documentElement.classList.add('sda'));
    await flush();
    a = await metric();
    await page.evaluate(async () => {
      for (let i = 0; i < 60; i++) {
        window.scrollBy(0, 120);
        await new Promise((ok) => requestAnimationFrame(ok));
      }
    });
    b = await metric();
    row['scroll: style recalcs / 60 frames'] = b.RecalcStyleCount - a.RecalcStyleCount;
    row['scroll: style ms total'] = +((b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000).toFixed(2);
    row['scroll: layouts'] = b.LayoutCount - a.LayoutCount;
    res[v] = row;
    await page.close();
  }
  console.log('\nChromium DevTools: width sweep split, and a 60-frame scroll with scroll-driven animations');
  console.table(res);
  return res;
}

writeFileSync(join(out, 'results.json'), JSON.stringify({ date: new Date().toISOString(), trials: TRIALS, results }, null, 2));
server.close();
