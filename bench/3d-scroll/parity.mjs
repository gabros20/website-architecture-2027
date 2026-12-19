// Optional visual check on the two exports. No instrumentation in timed runs.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { serve } from './server.mjs';
import assert from 'node:assert/strict';

const sharp = createRequire(new URL('../../code/package.json', import.meta.url))('sharp');
mkdirSync('.cache', { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
const shots = {};
try {
  for (const [name, root, entry] of [
    ['astro', '../../code/dist', 'bench/chair/index.html'],
    ['next', 'next/out', 'index.html'],
  ]) {
    const site = await serve(root, entry);
    try {
      for (const [width, height] of [[1280, 800], [390, 844]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        await page.goto(site.url);
        await page.waitForSelector('site-scene[data-state=ready]');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(450);
        for (const y of [0, 600, 1234]) {
          await page.evaluate(y => scrollTo(0,y), y);
          await page.waitForTimeout(300);
          const p = await page.locator('[data-pin-stage]').evaluate(el => Number(el.style.getPropertyValue('--p')));
          assert(Math.abs(p - y / (2 * height)) < .001);
          const key = width + '-' + y;
          const image = await page.screenshot({ path: '.cache/' + name + '-' + key + '.png' });
          const pixels = await sharp(image).removeAlpha().raw().toBuffer();
          if (name === 'astro') shots[key] = pixels;
          else {
            const mae = pixels.reduce((s,v,i) => s + Math.abs(v - shots[key][i]), 0) / pixels.length;
            console.log(key, 'mean absolute RGB difference', mae.toFixed(3), '/ 255');
            assert(mae < 1, 'Check composition in .cache/');
          }
        }
        await page.close();
      }
    } finally { site.close(); }
  }
} finally { await browser.close(); }
