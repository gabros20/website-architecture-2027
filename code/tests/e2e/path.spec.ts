// The `path` section on the home page: six stepping stones on a pinned 3D stage (scenes/stepping-stones), modelled
// on turntable.spec.ts. Poster first, real draws only while the reader scrolls the pinned span, the matching step
// lit beside the canvas, and a legible ordered list in flow under reduced motion, without WebGL 2 and without JS.
import { expect, test, type Page } from '@playwright/test';
import { heavyAssets, sample } from './helpers.ts';

const heavy = heavyAssets();
function stoneRequests(page: Page) {
  const requests: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (heavy[path.slice(1)]?.includes('scene:stepping-stones')) requests.push(path);
  });
  return requests;
}

/** Counts real draws on the stones canvas (the scene draws only when the scroll position or the size changes). */
async function countDraws(page: Page) {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawElements;
    proto.drawElements = function (...args) {
      draw.apply(this, args);
      const canvas = this.canvas;
      if (canvas instanceof HTMLCanvasElement && canvas.closest('.path')) canvas.dataset.draws = String(Number(canvas.dataset.draws ?? 0) + 1);
    };
  });
}

/** Scrolls so the pin has travelled `fraction` of its span; resolves once the stage reports it. */
async function travel(page: Page, fraction: number) {
  const pin = page.locator('.path site-pin');
  await pin.evaluate((el, p) => {
    const stage = el.querySelector('[data-pin-stage]')!;
    scrollBy(0, el.getBoundingClientRect().top + p * (el.clientHeight - stage.clientHeight));
  }, fraction);
  await expect.poll(() => pin.locator('[data-pin-stage]').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--p')))).toBeCloseTo(fraction, 2);
}

const opacity = (page: Page, n: number) => page.locator('.path-steps li').nth(n).evaluate((li) => Number(getComputedStyle(li).opacity));

for (const width of [1440, 390]) {
  test(`stones at ${width}: poster first, draws only while scrolling, the matching step lit`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const requests = stoneRequests(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await countDraws(page);
    await page.goto(sample('home').path, { waitUntil: 'networkidle' });
    expect(requests, 'no stones code before the section comes near').toEqual([]);

    const pin = page.locator('.path site-pin');
    await expect(pin).toHaveAttribute('data-ready');
    await pin.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const scene = pin.locator('site-scene');
    const poster = scene.locator('.site-scene__poster');
    await expect(poster.locator('img')).toHaveAttribute('src', '/stones/poster.webp');
    await expect(scene).toHaveAttribute('data-state', 'ready');
    const canvas = scene.locator('canvas');
    await expect(canvas).toHaveCSS('opacity', '1');
    expect(requests.length).toBeGreaterThan(0);

    const draws = async () => Number(await canvas.getAttribute('data-draws'));
    for (const fraction of [0.15, 0.5, 0.9, 0.3]) {
      const before = await draws();
      await travel(page, fraction);
      await expect.poll(draws).toBeGreaterThan(before);
      expect(Math.abs((await canvas.boundingBox())!.y)).toBeLessThan(2);
    }
    // Standing still draws nothing.
    const still = await draws();
    await page.waitForTimeout(500);
    expect(await draws()).toBe(still);

    // Early in the walk the first step is the brightest; at the end, the last one is.
    await travel(page, 0.2);
    await expect.poll(async () => (await opacity(page, 0)) > (await opacity(page, 5))).toBe(true);
    await travel(page, 0.97);
    await expect.poll(async () => (await opacity(page, 5)) > (await opacity(page, 0))).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('reduced motion: the poster and every step in flow, no stones code', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests = stoneRequests(page);
  await page.goto(sample('home').path, { waitUntil: 'networkidle' });
  const section = page.locator('.path');
  await section.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await expect(section.locator('canvas')).toHaveCount(0);
  await expect(section.locator('[data-pin-stage]')).toHaveCSS('position', 'static');
  const steps = section.locator('.path-steps li');
  await expect(steps).toHaveCount(6);
  for (let i = 0; i < 6; i++) expect(await opacity(page, i)).toBe(1);
  expect(requests).toEqual([]);
});

test('WebGL 2 unavailable: the pin collapses and the steps stay legible', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error override the overloaded method for this test
    HTMLCanvasElement.prototype.getContext = function (type: string) { return type === 'webgl2' ? null : get.call(this, type as '2d'); };
  });
  await page.goto(sample('home').path);
  const section = page.locator('.path');
  await section.scrollIntoViewIfNeeded();
  const scene = section.locator('site-scene');
  await expect(scene).toHaveAttribute('data-state', 'error');
  await expect(scene.locator('.site-scene__poster')).toHaveCSS('opacity', '1');
  expect(await section.locator('site-pin').evaluate((el) => el.clientHeight - el.querySelector('[data-pin-stage]')!.clientHeight)).toBe(0);
  for (let i = 0; i < 6; i++) expect(await opacity(page, i)).toBe(1);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the poster and the six steps are in the HTML, each rung linked', async ({ page }) => {
    await page.goto(sample('home').path);
    const section = page.locator('.path');
    await expect(section.locator('img[src="/stones/poster.webp"]')).toHaveCount(1);
    await expect(section.locator('.path-steps li')).toHaveCount(6);
    await expect(section.locator('.path-steps li h3 a[href]')).toHaveCount(6);
    await expect(section.locator('.path-steps li[data-here]')).toHaveCount(1);
  });
});
