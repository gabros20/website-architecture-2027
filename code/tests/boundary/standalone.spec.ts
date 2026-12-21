// The runtime kit works without Astro (spec: repository boundary).
import { test, expect } from '@playwright/test';

test('standalone.html mounts the scene and the elements with no Astro build', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/boundary/standalone.html');
  await expect(page.locator('html')).toHaveAttribute('data-arrived', '');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('site-reveal')).toHaveAttribute('data-revealed', '');
  await page.getByRole('button', { name: 'Reveal' }).click();
  const ink = page.locator('site-scene[scene="ink-reveal"]');
  await expect(ink).toHaveAttribute('data-state', 'ready');
  await expect(ink.locator('canvas')).toHaveCount(1);
  // The stepping stones build their geometry from the page's data-values: no asset, no build.
  await page.getByRole('button', { name: 'Show the stones' }).click();
  const stones = page.locator('site-scene[scene="stepping-stones"]');
  await expect(stones).toHaveAttribute('data-state', 'ready');
  await expect(stones.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});
