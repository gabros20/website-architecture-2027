// After CHAIR_BENCH=1 pnpm build, capture the chair's first draw and verify WebP parity.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { serve } from './serve.ts';

/** @typedef {Window & {chairFrame?: {image: string, progress: number}}} CaptureWindow */

const size = 1200;
const { server, url } = await serve('dist');
try {
  const browser = await chromium.launch({
    executablePath: process.env.CHAIR_CHROMIUM,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.addInitScript(() => {
      const prototype = WebGL2RenderingContext.prototype;
      const draw = prototype.drawElements;
      prototype.drawElements = function (...args) {
        draw.apply(this, args);
        const canvas = this.canvas;
        if (!(canvas instanceof HTMLCanvasElement)) return;
        const stage = canvas.closest('site-scene[scene="chair-turn"]')?.parentElement;
        const capture = /** @type {CaptureWindow} */ (window);
        if (stage && !capture.chairFrame) {
          capture.chairFrame = {
            image: canvas.toDataURL(),
            progress: Number(stage.style.getPropertyValue('--p')),
          };
        }
      };
    });
    await page.goto(url + '/bench/chair/');
    const scene = page.locator('site-scene[scene="chair-turn"]');
    await scene.waitFor({ timeout: 10_000 });
    await page.locator('site-scene[data-state="ready"]').waitFor({ timeout: 10_000 });
    const frame = await page.evaluate(() => (/** @type {CaptureWindow} */ (window)).chairFrame);
    assert(frame, 'No indexed chair draw was captured');
    assert.equal(frame.progress, 0);
    const png = Buffer.from(frame.image.split(',')[1], 'base64');
    const { width, height, hasAlpha } = await sharp(png).metadata();
    assert.equal(width, size);
    assert.equal(height, size);
    assert(hasAlpha);
    const rgba = await sharp(png).raw().toBuffer();
    const opaque = rgba.filter((value, i) => i % 4 === 3 && value === 255).length;
    assert(opaque > size * size / 20 && opaque < size * size / 2, 'Expected a chair against a transparent stage');

    const webp = await sharp(png).webp({ quality: 84 }).toBuffer();
    assert(webp.length <= 70_000, `Chair poster is ${webp.length} bytes (limit 70,000)`);
    const plate = await sharp('public/iv/studio.webp').resize(size, size, { fit: 'fill' }).toBuffer();
    /** @param {Buffer} input */
    const composite = input => sharp(plate).composite([{ input }]).removeAlpha().raw().toBuffer();
    const first = await composite(png);
    const poster = await composite(webp);
    const error = first.reduce((sum, value, i) => sum + Math.abs(value - poster[i]), 0) / first.length;
    assert(error < 1, 'Mean absolute poster/first-frame RGB difference exceeds 1/255');
    await writeFile('public/iv/poster.webp', webp);
    console.log(`Poster ${webp.length} bytes. Mean absolute RGB difference on the studio plate ${error.toFixed(3)}/255.`);
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
