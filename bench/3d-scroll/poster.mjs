// Run after a CHAIR_BENCH=1 starter build. Capture before the drawing buffer clears.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { serve } from '../../code/scripts/serve.ts';
const sharp = createRequire(new URL('../../code/package.json', import.meta.url))('sharp');
const { server, url } = await serve('../../code/dist');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
  page.on('pageerror', console.error);
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      draw.apply(this, args);
      window.poster ??= this.canvas.toDataURL();
    };
  });
  await page.goto(url + '/bench/chair/');
  await page.waitForSelector('site-scene[data-state=ready]', { timeout: 10000 });
  const image = await page.evaluate(() => window.poster);
  const png = Buffer.from(image.split(',')[1], 'base64');
  console.log(await sharp(png).webp({ quality: 91 }).toFile('../../code/public/iv/poster.webp'));
} finally {
  await browser.close();
  server.close();
}
