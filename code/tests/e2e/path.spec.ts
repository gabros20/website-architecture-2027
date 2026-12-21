// The `path` section on the home page: six stepping stones on a pinned 3D stage (scenes/stepping-stones), modelled
// on turntable.spec.ts. Poster first, a stepped pin (each scroll settles on the next stone, the camera walks there
// on its own clock and draws only while it moves), the matching step lit beside the canvas, and a legible ordered list in flow under reduced motion, without WebGL 2 and without JS.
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

const stage = (page: Page) => page.locator('.path [data-pin-stage]');
const prop = (page: Page, name: string) => stage(page).evaluate((el, n) => parseFloat(getComputedStyle(el).getPropertyValue(n)) || 0, name);
const STOPS = 6; // the overview, then one stop per stone: 0…6

/** A scroll of `dy` pixels, as one wheel flick or key press would make it. */
const nudge = (page: Page, dy: number) => page.evaluate((d) => scrollBy(0, d), dy);

/** The pin settles the page on stop `k`, and the camera walks there and rests on it, not between two stones. The
 * walk ends by writing the stop exactly; "close" would still be easing its last frames. */
async function settlesAt(page: Page, k: number) {
  await expect.poll(() => prop(page, '--p'), { timeout: 5000 }).toBeCloseTo(k / STOPS, 2);
  await expect.poll(() => prop(page, '--s'), { timeout: 5000 }).toBe(k);
}

const opacity = (page: Page, n: number) => page.locator('.path-steps li').nth(n).evaluate((li) => Number(getComputedStyle(li).opacity));

for (const width of [1440, 390]) {
  test(`stones at ${width}: poster first, one scroll one stone, the matching step lit`, async ({ page }) => {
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

    // A small scroll goes to the next stone, the next one to the one after; a small scroll up comes back.
    for (const [dy, k] of [[80, 1], [80, 2], [-80, 1]] as const) {
      const before = await draws();
      await nudge(page, dy);
      await settlesAt(page, k);
      expect(await draws()).toBeGreaterThan(before);
      expect(Math.abs((await canvas.boundingBox())!.y)).toBeLessThan(2);
    }
    // At stone 1 its step is the brightest.
    await expect.poll(async () => (await opacity(page, 0)) > (await opacity(page, 5))).toBe(true);
    // Standing still draws nothing.
    const still = await draws();
    await page.waitForTimeout(500);
    expect(await draws()).toBe(still);

    // A long scroll lands on the next stop past where it stopped: here the last stone.
    const span = await pin.evaluate((el) => el.clientHeight - el.querySelector('[data-pin-stage]')!.clientHeight);
    await nudge(page, span * 0.75);
    await settlesAt(page, STOPS);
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
