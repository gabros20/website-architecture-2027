// Reduced motion gives deterministic, full-length views. Decode lazy media before shooting below the fold.
import { test, expect } from '@playwright/test';
import { routes } from '../e2e/helpers.ts';

for (const entry of routes.entries) {
  const name = entry.key === 'page:work' ? 'content' : entry.key === 'work:forma' ? 'case-study' : entry.id;
  for (const width of [375, 1280]) {
    test(`${name} ${entry.locale} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(entry.path);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((image) => {
          image.loading = 'eager';
          return image.decode();
        }));
      });
      await expect(page).toHaveScreenshot(`${name}-${entry.locale}-${width}.png`, { fullPage: true });
    });
  }
}
