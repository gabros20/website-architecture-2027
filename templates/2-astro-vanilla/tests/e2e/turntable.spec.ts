import { expect, test, type Page } from '@playwright/test';
import { heavyAssets, routes, sample } from './helpers.ts';

/** The chair lives on the Benchmarks page (M4, “The test object”). */
const bench = (locale: string) => routes.entries.find((e) => e.key === 'page:benchmarks' && e.locale === locale)!.path;

const heavy = heavyAssets();
function chairRequests(page: Page) {
  const requests: string[] = [];
  page.on('request', r => {
    const path = new URL(r.url()).pathname;
    if (heavy[path.slice(1)]?.includes('scene:chair-turn') || /\/iv\/(iv.glb|walnut.jpg)$/.test(path)) requests.push(path);
  });
  return requests;
}

async function reachChair(page: Page) {
  const pin = page.locator('.turntable site-pin');
  await expect(pin).toHaveAttribute('data-ready');
  await pin.evaluate(el => el.scrollIntoView({ block: 'start' }));
  return pin.locator('site-scene');
}

for (const [locale, width] of [['en', 1280], ['hu', 390]] as const) {
  test(`chair at ${width}: poster first, then real draws across the sticky span`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const requests = chairRequests(page);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype;
      const draw = proto.drawElements;
      proto.drawElements = function (...args) {
        draw.apply(this, args);
        const canvas = this.canvas;
        if (canvas instanceof HTMLCanvasElement && canvas.closest('.turntable')) {
          canvas.dataset.draws = String(Number(canvas.dataset.draws ?? 0) + 1);
        }
      };
    });
    let unblock!: () => void;
    const gate = new Promise<void>(resolve => { unblock = resolve; });
    await page.route('**/iv/iv.glb', async route => { await gate; await route.continue(); });
    await page.goto(bench(locale), { waitUntil: 'networkidle' });
    expect(requests).toEqual([]);
    const scene = await reachChair(page);
    await expect(scene).toHaveAttribute('data-state', 'loading');
    const poster = scene.locator('.site-scene__poster');
    await poster.locator('img').evaluate((img: HTMLImageElement) => img.decode());
    await expect(poster).toHaveCSS('opacity', '1');
    expect(await poster.locator('img').boundingBox()).toEqual(await scene.boundingBox());
    unblock();
    await expect(scene).toHaveAttribute('data-playing');
    await expect(scene.locator('canvas')).toHaveCSS('opacity', '1');
    await expect(poster).toHaveCSS('opacity', '0');
    expect(requests).toHaveLength(3);
    const canvas = scene.locator('canvas');
    const draws = async () => Number(await canvas.getAttribute('data-draws'));
    for (const fraction of [.1, .4, .75, .95, .25]) {
      const previous = await draws();
      await scene.evaluate((el, p) => {
        const pin = el.closest('site-pin')!;
        scrollBy(0, pin.getBoundingClientRect().top + p * (pin.clientHeight - el.clientHeight));
      }, fraction);
      await expect.poll(draws).toBeGreaterThan(previous);
      expect(Math.abs((await canvas.boundingBox())!.y)).toBeLessThan(2);
      await expect.poll(() => scene.evaluate(el => Number((el.parentElement!).style.getPropertyValue('--p')))).toBeCloseTo(fraction, 2);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(poster).toHaveCSS('opacity', '1');
    await expect(canvas).toHaveCSS('opacity', '0');
    await expect(scene).not.toHaveAttribute('data-playing');
    expect(errors).toEqual([]);
  });
}

test('reduced motion skips the chair until motion is enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests = chairRequests(page);
  await page.goto(bench('en'));
  const scene = await reachChair(page);
  await scene.locator('img').evaluate((img: HTMLImageElement) => img.decode());
  await expect(scene.locator('.site-scene__poster')).toHaveCSS('opacity', '1');
  await expect(scene.locator('canvas')).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(scene).toHaveAttribute('data-state', 'ready');
});

test('WebGL unavailable leaves a legible chair without a long empty scroll', async ({ page }) => {
  const requests = chairRequests(page);
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error override the overloaded method for this test
    HTMLCanvasElement.prototype.getContext = function (type: string) {
      return type === 'webgl2' ? null : get.call(this, type as '2d');
    };
  });
  await page.goto(bench('hu'));
  const scene = await reachChair(page);
  await expect(scene).toHaveAttribute('data-state', 'error');
  await expect(scene.locator('.site-scene__poster')).toHaveCSS('opacity', '1');
  await expect(page.locator('.turntable-index')).toBeHidden();
  const status = await scene.getByRole('status').boundingBox();
  const label = await page.locator('.turntable-label').boundingBox();
  expect(status!.y).toBeGreaterThan(label!.y + label!.height);
  expect(await scene.evaluate(el => el.closest('site-pin')!.clientHeight - el.clientHeight)).toBe(0);
  expect(requests).toEqual([]);
});

test('the interaction scene on rung 2 does not load the chair', async ({ page }) => {
  const requests = chairRequests(page);
  await page.goto(sample('case-study').path);
  await page.locator('[data-scene-start]').click();
  await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
  expect(requests).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the chair and caption remain in normal flow', async ({ page }) => {
    const requests = chairRequests(page);
    await page.goto(bench('en'));
    const section = page.locator('.turntable');
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole('heading')).toHaveText('What we measured');
    await expect(section.locator('[data-pin-stage]')).toHaveCSS('position', 'relative');
    await expect(section.locator('.turntable-index')).toBeHidden();
    await section.locator('img').evaluate((img: HTMLImageElement) => img.decode());
    expect(requests).toEqual([]);
  });
});
