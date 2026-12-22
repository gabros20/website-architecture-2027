// Focal points crop the same way in every engine: object-position comes from styles/focus.css (attribute rules),
// not from attr() or inline styles. Runs in Chromium with the site suite and in Firefox and WebKit via pnpm test:engines.
import { test, expect } from '@playwright/test';
import { sample } from './helpers.ts';

const pages = [sample('home').path, sample('case-study').path];

test('every image is positioned at its focal point from content/media.json', async ({ page }) => {
  let images = 0;
  let offCentre = 0;
  for (const path of pages) {
    await page.goto(path);
    const found = await page.locator('img[data-focus-x]').evaluateAll((list) => list.map((img) => ({
      x: img.getAttribute('data-focus-x'), y: img.getAttribute('data-focus-y'), position: getComputedStyle(img).objectPosition,
    })));
    images += found.length;
    for (const { x, y, position } of found) {
      expect(position, `${path}: image at ${x}/${y}`).toBe(`${x}% ${y}%`);
      if (x !== '50' || y !== '50') offCentre++;
    }
  }
  expect(images, 'the pages have images').toBeGreaterThan(0);
  expect(offCentre, 'at least one off-centre focal point is exercised').toBeGreaterThan(0);
});
