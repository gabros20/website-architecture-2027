// What each sizing variant renders, in Chromium, WebKit and Firefox:
//
//   frame    how close each variant stays to the 1680 design frame scaled down or up
//            (ideal = drawn px × window width / 1680), on 16:10 windows and one short window
//   zoom     how much text grows under browser zoom (a zoomed window is a narrower CSS
//            viewport; physical size = CSS px × zoom). WCAG 1.4.4 wants 200% reachable.
//   font     what a reader's 20px default font size does (Chromium and Firefox; WebKit has
//            no switch for it here)
//
//   node tests/bench/sizing/behaviour.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROLES, FRAME } from './gen.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
const pw = await import(process.env.PW ? pathToFileURL(process.env.PW).href : '@playwright/test');
const variants = ['static', 'range', 'frame', 'fluid', 'cqi'];

const server = createServer((req, res) => {
  const file = join(out, new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(out) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

const read = (page) => page.evaluate(() => {
  const px = (sel, prop) => parseFloat(getComputedStyle(document.querySelector(sel))[prop]);
  return { h1: px('.h1', 'fontSize'), body: px('.card .body', 'fontSize'), secpad: px('.sec:not(.hero) .wrap', 'paddingTop'), gap: px('.grid', 'columnGap') };
});

const WINDOWS = [[1024, 640], [1280, 800], [1420, 888], [1680, 1050], [1920, 1200], [2560, 1600], [1440, 760]];
const ZOOMS = [1, 1.25, 1.5, 2];
const report = { frame: {}, zoom: {}, font: {} };

for (const type of [pw.chromium, pw.webkit, pw.firefox]) {
  const engine = type.name();
  const browser = await type.launch(engine === 'firefox' ? { firefoxUserPrefs: {} } : {});
  for (const v of variants) {
    const page = await browser.newPage();
    await page.goto(`${origin}/${v}.html`);
    // Frame fidelity: % of the ideal proportional size.
    for (const [w, h] of WINDOWS) {
      await page.setViewportSize({ width: w, height: h });
      const got = await read(page);
      const k = w / FRAME.desktop;
      const row = {};
      for (const [role, key] of [['h1', 'h1'], ['body', 'body'], ['secpad', 'secpad']]) row[role] = +((100 * got[key]) / (ROLES[role][0] * k)).toFixed(1);
      ((report.frame[engine] ??= {})[`${w}×${h}`] ??= {})[v] = `${row.h1}/${row.body}/${row.secpad}`;
    }
    // Zoom: physical growth of body and h1 text at each zoom, on a 1440 and a 1920 window.
    for (const [W, H] of [[1440, 900], [1920, 1200]]) {
      let base;
      const cells = [];
      for (const z of ZOOMS) {
        await page.setViewportSize({ width: Math.round(W / z), height: Math.round(H / z) });
        const got = await read(page);
        const phys = { h1: got.h1 * z, body: got.body * z };
        base ??= phys;
        cells.push(`${(phys.body / base.body).toFixed(2)}/${(phys.h1 / base.h1).toFixed(2)}`);
      }
      ((report.zoom[engine] ??= {})[`${W} window`] ??= {})[v] = cells.join(' ');
    }
    await page.close();
  }
  // Reader's default font size 20px instead of 16px.
  if (engine !== 'webkit') {
    const ctx = engine === 'firefox'
      ? await (await type.launch({ firefoxUserPrefs: { 'font.size.variable.x-western': 20 } })).newContext()
      : await browser.newContext();
    for (const v of variants) {
      const page = await ctx.newPage();
      if (engine === 'chromium') {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Page.enable');
        await cdp.send('Page.setFontSizes', { fontSizes: { standard: 20 } });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${origin}/${v}.html`);
      const root = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      const got = await read(page);
      // Same page at 16px for the ratio.
      const ref = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await ref.goto(`${origin}/${v}.html`);
      const base = await read(ref);
      await ref.close();
      ((report.font[engine] ??= {}))[v] = `root ${root}px: body ×${(got.body / base.body).toFixed(2)}, h1 ×${(got.h1 / base.h1).toFixed(2)}`;
      await page.close();
    }
    if (engine === 'firefox') await ctx.browser().close();
    else await ctx.close();
  }
  await browser.close();
}

console.log('\nFRAME FIDELITY — % of drawn size × window/1680, as h1/body/section padding (100 = exact)');
for (const [e, rows] of Object.entries(report.frame)) { console.log(e); console.table(rows); }
console.log('\nZOOM — physical text growth body/h1 at 100%, 125%, 150%, 200%');
for (const [e, rows] of Object.entries(report.zoom)) { console.log(e); console.table(rows); }
console.log('\nREADER FONT SIZE 20px — growth vs the 16px default, 1440×900');
console.table(report.font);
writeFileSync(join(out, 'behaviour.json'), JSON.stringify({ date: new Date().toISOString(), report }, null, 2));
server.close();
