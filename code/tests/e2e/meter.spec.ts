// The live meter (elements/site-meter.js over motion/probe.js): what it prints must be what the browser measured,
// in the page's own language, with nothing rounded in our favour (IA section 4.6, risk R3). Without JavaScript the
// build values from content/shared/facts.json stay. Nothing leaves the page.
import { expect, test, type Page } from '@playwright/test';
import { content, sample } from './helpers.ts';

const home = sample('home').path;
/** Weigh.astro and site-meter.js format a kilobyte figure the same way: one decimal under 100 KB, none above. */
const amount = (kb: number) => kb >= 1000 ? `${new Intl.NumberFormat('hu', { maximumFractionDigits: 1 }).format(kb / 1000)} MB`
  : `${new Intl.NumberFormat('hu', { maximumFractionDigits: kb >= 100 ? 0 : 1 }).format(kb)} KB`;
const chart = (page: Page, anchor: string, key: string) => page.locator(`#${anchor} + section [data-chart="${key}"]`);
const printed = (page: Page, anchor: string, key: string) => chart(page, anchor, key).locator('.here [data-v]').textContent();

/** What probe.js counts, computed here from the same Performance entries without the probe: every JavaScript
 * file at its compressed size, network or cache alike (a fresh visit reports it in every engine). */
const measuredJs = (page: Page) => page.evaluate(() => (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
  .filter((r) => /\.m?js$/.test(r.name.split(/[?#]/)[0])).reduce((s, r) => s + r.encodedBodySize, 0) / 1024);

test('this page’s row prints the page’s own Performance entries, on the same scale as the references', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).origin !== new URL(baseURL!).origin) outside.push(r.url()); });
  await page.goto(home, { waitUntil: 'networkidle' });
  const meter = page.locator('#bill + section site-meter');
  await meter.scrollIntoViewIfNeeded();
  await expect(meter).toHaveAttribute('data-live-on');
  // The meter writes at most once a second: poll until it has caught up with the entries.
  await expect.poll(async () => (await printed(page, 'bill', 'js')) === amount(await measuredJs(page))).toBe(true);
  await expect(chart(page, 'bill', 'fcp').locator('.here [data-v]')).toHaveText(/^\d+(,\d)? s$/);
  // The largest row fills the track; this page's JavaScript is a fraction of the median page's.
  const js = chart(page, 'bill', 'js');
  await expect(js.locator('.row').last().locator('.bar')).toHaveAttribute('width', '100');
  expect(Number(await js.locator('.here .later').getAttribute('width'))).toBeLessThan(100);

  // The closing section reads the same probe: its JavaScript row equals the opening one once nothing more loads.
  const total = page.locator('#total + section site-meter');
  await total.scrollIntoViewIfNeeded();
  await expect(total).toHaveAttribute('data-live-on');
  await expect(chart(page, 'total', 'total').locator('.here [data-v]')).toHaveText(/KB|MB/);
  await page.waitForTimeout(1200);
  const closing = await printed(page, 'total', 'js');
  await meter.scrollIntoViewIfNeeded();
  await expect.poll(() => printed(page, 'bill', 'js')).toBe(closing);
  expect(outside, 'no request leaves the page').toEqual([]);
});

test('a repeat visit still shows what the page loaded, not 0', async ({ page }) => {
  await page.goto(home, { waitUntil: 'networkidle' });
  // A reload serves the files from the HTTP cache: the row must not fall to 0 (Safari hides both sizes then, and
  // the meter takes them from the build's list).
  await page.reload({ waitUntil: 'networkidle' });
  const meter = page.locator('#bill + section site-meter');
  await meter.scrollIntoViewIfNeeded();
  await expect(meter).toHaveAttribute('data-live-on');
  await expect.poll(async () => parseFloat(((await printed(page, 'bill', 'js')) ?? '0').replace(',', '.'))).toBeGreaterThan(1);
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
  test('this page’s row shows the build facts, and a chart with none stays hidden', async ({ page }) => {
    await page.goto(home);
    const facts = content.facts.items;
    const value = (id: string) => facts.find((f) => f.id === id)!.value!;
    await expect(page.locator('#bill + section site-meter')).not.toHaveAttribute('data-live-on');
    expect(await printed(page, 'bill', 'js')).toBe(amount(value('home-js') + value('home-js-later')));
    await expect(chart(page, 'bill', 'js').locator('.here .build-only')).toBeVisible();
    await expect(chart(page, 'total', 'total')).toBeHidden();
  });
});
