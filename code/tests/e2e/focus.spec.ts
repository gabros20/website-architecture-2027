// Focal points crop the same way in every engine: object-position comes from styles/focus.css (attribute rules),
// not from attr() or inline styles. Runs in Chromium with the site suite and in Firefox and WebKit via pnpm test:engines.
import { test, expect } from '@playwright/test';
import { content, sample } from './helpers.ts';

const media = new Map(content.media.items.map((m) => [m.id, m]));
// The ladder index draws its rungs (RungCover), so photographs live on home and the rung pages.
const pages = [sample('home').path, sample('case-study').path];

test('every image is positioned at its focal point from content/media.json', async ({ page }) => {
  let offCentre = 0;
  for (const path of pages) {
    await page.goto(path);
    const images = await page.locator('img[data-focus-x]').evaluateAll((list) => list.map((img) => ({
      x: img.getAttribute('data-focus-x'), y: img.getAttribute('data-focus-y'), position: getComputedStyle(img).objectPosition,
    })));
    expect(images.length, `${path} has images`).toBeGreaterThan(0);
    for (const { x, y, position } of images) {
      expect(position, `${path}: image at ${x}/${y}`).toBe(`${x}% ${y}%`);
      if (x !== '50' || y !== '50') offCentre++;
    }
  }
  expect(offCentre, 'at least one off-centre focal point is exercised').toBeGreaterThan(0);
});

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
