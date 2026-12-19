// Asset isolation: pages fetch no scene or engine code they don't use; interaction-tier scenes fetch nothing
// until the button is pressed. Classes of chunks come from the bundle graph (.astro/asset-classes.json).
import { test, expect, type Page } from '@playwright/test';
import { heavyAssets, routes, sample, content } from './helpers.ts';

const heavy = heavyAssets();
test.beforeAll(() => expect(Object.keys(heavy).length, 'build wrote .astro/asset-classes.json').toBeGreaterThan(0));

function record(page: Page) {
  const fetched: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname.replace(/^\//, '');
    if (heavy[path]) fetched.push(`${path} (${heavy[path]})`);
  });
  return fetched;
}

for (const entry of routes.entries.filter((e) => !['home'].includes(e.template))) {
  test(`${entry.path} fetches no scene or engine code on load and scroll`, async ({ page }) => {
    const fetched = record(page);
    await page.goto(entry.path, { waitUntil: 'networkidle' });
    await page.mouse.wheel(0, 20000);
    await page.waitForTimeout(800);
    expect(fetched).toEqual([]);
  });
}

test('the case study fetches its scene only after the button is pressed', async ({ page }) => {
  const fetched = record(page);
  await page.goto(sample('case-study').path, { waitUntil: 'networkidle' });
  expect(fetched).toEqual([]);
  await page.getByRole('button', { name: content.strings.hu.sceneStart }).click();
  await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
  expect(fetched.some((f) => f.includes('scene:ink-reveal'))).toBe(true);
});

test('the home page loads its visible-tier scene', async ({ page }) => {
  const fetched = record(page);
  await page.goto(sample('home').path);
  await expect(page.locator('.hero site-scene')).toHaveAttribute('data-state', 'ready');
  expect(fetched.some((f) => f.includes('scene:fluted-glass'))).toBe(true);
});
