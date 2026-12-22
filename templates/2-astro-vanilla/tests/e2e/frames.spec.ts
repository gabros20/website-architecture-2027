// The Effects page has to stay smooth, so its work per frame has a limit (budgets.json, `frames`). A script scrolls
// through each moving section with the processor slowed four times, and the browser reports how long the main thread
// was busy: scripts, styles, layout and paint. That is the part our code decides. How fast the graphics chip draws
// depends on the machine, so the page shows it live (elements/site-frames.js) and no test judges it here.
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { routes } from './helpers.ts';

const path = routes.entries.find((e) => e.key === 'page:effects' && e.locale === 'en')!.path;
const { slowdown, busyMs } = JSON.parse(readFileSync('budgets.json', 'utf8')).frames as { slowdown: number; busyMs: Record<string, number> };
const FRAMES = 60;

/** Scrolls from one position to another in FRAMES frames and returns the busy time per frame, in ms. */
async function busyPerFrame(page: Page, from: number, to: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration')!.value * 1000;
  const passes: number[] = [];
  // Other programs can only make a pass slower, so the fastest of three is the page's own cost.
  for (let i = 0; i < 3; i++) {
    const before = await busy();
    await page.evaluate(([a, b, n]) => new Promise<void>((done) => {
      let f = 0;
      const step = () => { scrollTo(0, a + ((b - a) * ++f) / n); if (f < n) requestAnimationFrame(step); else done(); };
      requestAnimationFrame(step);
    }), [from, to, FRAMES] as const);
    passes.push(((await busy()) - before) / FRAMES);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return Math.min(...passes);
}

for (const [name, selector, scene] of [['shader', 'site-lab', true], ['chair', '.turntable', true], ['pinned', '.rail', false]] as const) {
  test(`${name}: at most ${busyMs[name]} ms of work per frame on a processor ${slowdown} times slower`, async ({ page }) => {
    await page.goto(path);
    const section = page.locator(selector);
    await section.scrollIntoViewIfNeeded();
    if (scene) await expect(section.locator('site-scene')).toHaveAttribute('data-state', 'ready');
    const { top, height } = await section.evaluate((el) => ({ top: el.getBoundingClientRect().top + scrollY, height: el.clientHeight }));
    const ms = await busyPerFrame(page, Math.max(0, top - 200), top + Math.max(200, height - 900));
    test.info().annotations.push({ type: 'busy ms per frame', description: ms.toFixed(2) });
    console.log(`${name}: ${ms.toFixed(2)} ms`);
    expect(ms).toBeLessThanOrEqual(busyMs[name]!);
  });
}

test('the lab: another effect mounts in place, settings reach it, and the graph starts again', async ({ page }) => {
  await page.goto(path);
  const lab = page.locator('site-lab');
  const scene = lab.locator('site-scene');
  await lab.scrollIntoViewIfNeeded();
  await expect(scene).toHaveAttribute('data-state', 'ready');
  await expect(lab.locator('[data-frames="late"]')).toHaveText(/\d+ \/ \d+/);
  const full = await scene.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width);
  await lab.getByRole('radio', { name: 'Half', exact: true }).check();
  await expect.poll(() => scene.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBe(Math.floor(full / 2));

  for (const name of ['Dither', 'Print']) await lab.getByRole('radio', { name: name, exact: true }).check(); // the second click lands while the first still loads
  await expect(scene).toHaveAttribute('scene', 'halftone-print');
  await expect(scene).toHaveAttribute('data-state', 'ready');
  await expect(scene.locator('canvas')).toHaveCount(1);
  await expect(lab.locator('[data-about]:visible')).toHaveCount(1);
  await lab.getByRole('radio', { name: 'Full', exact: true }).check();
  await expect.poll(() => scene.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBe(full);
});

test('the pinned section counts frames only while the page scrolls', async ({ page }) => {
  await page.goto(path);
  const late = page.locator('.rail [data-frames="late"]');
  await page.locator('.rail').evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY));
  await page.waitForTimeout(300);
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); }
  await expect(late).toHaveText(/\d+ \/ \d+/);
  await page.waitForTimeout(1200); // the last scroll settles, and the numbers are written twice a second
  const text = await late.textContent();
  await page.waitForTimeout(900);
  expect(await late.textContent()).toBe(text);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no effect starts by itself; choosing one draws a still', async ({ page }) => {
    await page.goto(path);
    const scene = page.locator('site-lab site-scene');
    await scene.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await expect(scene.locator('canvas')).toHaveCount(0);
    await page.locator('site-lab').getByRole('radio', { name: 'Print', exact: true }).check();
    await expect(scene).toHaveAttribute('data-state', 'ready');
    await expect(scene).not.toHaveAttribute('data-playing');
  });
});
