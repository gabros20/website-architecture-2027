// The hero's picture keeps its subject in view on a narrow screen, in every engine (pnpm test:engines).
import { test, expect } from '@playwright/test';
import { content, sample } from './helpers.ts';

const media = new Map(content.media.items.map((m) => [m.id, m]));

test('the hero photograph keeps its subject on a phone-shaped screen', async ({ page }) => {
  const fold = media.get('fold')!;
  const [x, y] = fold.focal.map((v) => Math.round(v * 100));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(sample('home').path);
  const img = page.locator(`.hero img[data-focus-x="${x}"][data-focus-y="${y}"]`).first();
  await img.scrollIntoViewIfNeeded();
  await expect(img).toHaveCSS('object-fit', 'cover');
  await expect(img).toHaveCSS('object-position', `${x}% ${y}%`);
});
