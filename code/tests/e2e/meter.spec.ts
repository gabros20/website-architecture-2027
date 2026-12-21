// The live meter (elements/site-meter.js over motion/probe.js): what it prints must be what the browser measured,
// in the page's own language, with nothing rounded in our favour (IA section 4.6, risk R3). Without JavaScript the
// build values from content/shared/facts.json stay. Nothing leaves the page.
import { expect, test, type Page } from '@playwright/test';
import { content, sample } from './helpers.ts';

const home = sample('home').path;
const kb = (bytes: number) => new Intl.NumberFormat('hu', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1024);
const tile = (page: Page, anchor: string, key: string) => page.locator(`#${anchor} + section [data-live="${key}"]`);
const printed = (page: Page, anchor: string, key: string) => tile(page, anchor, key).locator('.num').textContent();

/** What probe.js counts, computed here from the same Performance entries, without the probe. */
const measured = (page: Page, kind: 'css' | 'html') => page.evaluate((k) => {
  if (k === 'html') return (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).transferSize;
  return (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    .filter((r) => /\.css$/.test(r.name.split(/[?#]/)[0])).reduce((s, r) => s + r.transferSize, 0);
}, kind);

test('live tiles print the page’s own Performance entries, and the two page bills agree', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).origin !== new URL(baseURL!).origin) outside.push(r.url()); });
  await page.goto(home, { waitUntil: 'networkidle' });
  const meter = page.locator('#bill + section site-meter');
  await meter.scrollIntoViewIfNeeded();
  await expect(meter).toHaveAttribute('data-live-on');
  // The meter writes at most once a second: poll until it has caught up with the entries.
  await expect.poll(() => printed(page, 'bill', 'page.css')).toBe(kb(await measured(page, 'css')));
  await expect.poll(() => printed(page, 'bill', 'page.html')).toBe(kb(await measured(page, 'html')));
  await expect(tile(page, 'bill', 'page.js.initial').locator('.unit')).toHaveText('KB');

  // The closing bill (H15) reads the same probe: its first-JavaScript figure equals the opening one (H2).
  const total = page.locator('#total + section site-meter');
  await total.scrollIntoViewIfNeeded();
  await expect(total).toHaveAttribute('data-live-on');
  await page.waitForTimeout(1200);
  const closing = await printed(page, 'total', 'page.js.initial');
  await meter.scrollIntoViewIfNeeded();
  await expect.poll(() => printed(page, 'bill', 'page.js.initial')).toBe(closing);
  expect(outside, 'no request leaves the page').toEqual([]);
});

test('the scene meter fills its rows once the stones have drawn', async ({ page }) => {
  await page.goto(home);
  const section = page.locator('.path');
  await section.locator('site-pin').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await expect(section.locator('site-scene')).toHaveAttribute('data-state', 'ready');
  const meter = section.locator('site-meter');
  await meter.scrollIntoViewIfNeeded();
  await expect(meter).toHaveAttribute('data-live-on');
  await expect(meter.locator('[data-live="loaded"] [data-live-value]')).toHaveText(/^\d+(,\d)? s /);
  await expect(meter.locator('[data-live="code"] [data-live-value]')).toHaveText(/KB/);
});

test('reduced motion: the scene meter says why nothing loaded, in words', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(home);
  const meter = page.locator('.path site-meter');
  await meter.scrollIntoViewIfNeeded();
  await expect(meter).toHaveAttribute('data-live-on');
  const labels = JSON.parse((await meter.getAttribute('data-labels'))!);
  await expect(meter.locator('[data-live="loaded"] [data-live-value]')).toHaveText(labels.reduced);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the tiles keep the build values from facts.json', async ({ page }) => {
    await page.goto(home);
    const facts = content.facts.items;
    const fact = (id: string) => ({ value: facts.find((f) => f.id === id)!.value! });
    await expect(page.locator('#bill + section site-meter')).not.toHaveAttribute('data-live-on');
    expect(await printed(page, 'bill', 'page.js.initial')).toBe(new Intl.NumberFormat('hu').format(fact('home-js').value));
    expect(await printed(page, 'bill', 'page.css')).toBe(new Intl.NumberFormat('hu').format(fact('page-css').value));
  });
});
