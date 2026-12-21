// After PUBLIC_PREVIEW=1 pnpm build, capture the stepping-stones scene's first draw on /_specimen/ at progress 0
// and write it as public/stones/poster.webp, checked against the draw (adapted from scripts/chair-poster.mjs).
// The poster is the site's own output, not a generated image. Then run `pnpm build` again.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { serve } from './serve.ts';

/** @typedef {Window & {stonesFrame?: {image: string, progress: number, width: number, height: number}}} CaptureWindow */

const [width, height] = [1600, 900];
const { server, url } = await serve('dist');
try {
  const browser = await chromium.launch({
    executablePath: process.env.CHAIR_CHROMIUM,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.addInitScript(() => {
      const prototype = WebGL2RenderingContext.prototype;
      const draw = prototype.drawElements;
      prototype.drawElements = function (...args) {
        draw.apply(this, args);
        const canvas = this.canvas;
        if (!(canvas instanceof HTMLCanvasElement)) return;
        const stage = canvas.closest('[data-pin-stage]');
        const capture = /** @type {CaptureWindow} */ (window);
        if (canvas.closest('site-scene[scene="stepping-stones"]') && stage instanceof HTMLElement && !capture.stonesFrame) {
          capture.stonesFrame = {
            image: canvas.toDataURL(), width: canvas.width, height: canvas.height,
            progress: Number(stage.style.getPropertyValue('--p')) || 0,
          };
        }
      };
    });
    await page.goto(url + '/_specimen/');
    const scene = page.locator('site-scene[scene="stepping-stones"]').first();
    // Stop just above the pin, so the scene loads at progress 0.
    await page.evaluate(() => {
      const pin = document.querySelector('site-scene[scene="stepping-stones"]')?.closest('site-pin');
      if (pin) scrollTo(0, pin.getBoundingClientRect().top + scrollY - innerHeight * 0.6);
    });
    await scene.and(page.locator('[data-state="ready"]')).waitFor({ timeout: 20_000 });
    const frame = await page.evaluate(() => (/** @type {CaptureWindow} */ (window)).stonesFrame);
    assert(frame, 'No indexed stepping-stones draw was captured');
    assert.equal(frame.progress, 0);
    assert.equal(frame.width, width);
    assert.equal(frame.height, height);
    const png = await sharp(Buffer.from(frame.image.split(',')[1], 'base64')).removeAlpha().png().toBuffer();
    const webp = await sharp(png).webp({ quality: 82 }).toBuffer();
    assert(webp.length <= 40_000, `Stones poster is ${webp.length} bytes (limit 40,000)`);
    const [first, poster] = await Promise.all([png, webp].map((b) => sharp(b).removeAlpha().raw().toBuffer()));
    const error = first.reduce((sum, value, i) => sum + Math.abs(value - poster[i]), 0) / first.length;
    assert(error < 1.5, `Mean absolute poster/first-frame RGB difference ${error.toFixed(3)}/255 exceeds 1.5/255`);
    await writeFile('public/stones/poster.webp', webp);
    console.log(`Poster ${webp.length} bytes. Mean absolute RGB difference ${error.toFixed(3)}/255.`);
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
