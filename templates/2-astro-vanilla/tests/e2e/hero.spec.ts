// The home page's hero scene: it loads on its own, stays a still under reduced motion, pauses when nobody sees it,
// and never leaves a second canvas behind. A home page without a hero scene can delete this file.
import { test, expect } from '@playwright/test';
import { content, sample } from './helpers.ts';

const home = sample('home').path;
const contact = sample('contact').path;
const s = content.strings.hu;

test('the scene loads by itself', async ({ page }) => {
  await page.goto(home);
  await expect(page.locator('.hero site-scene')).toHaveAttribute('data-state', 'ready');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no autoplay: the visible-tier scene keeps its poster', async ({ page }) => {
    await page.goto(home);
    await page.waitForTimeout(1500);
    await expect(page.locator('.hero site-scene')).not.toHaveAttribute('data-state', /./);
    await expect(page.locator('site-scene canvas')).toHaveCount(0);
  });
});

test('turning on reduced motion while a scene runs stops it; turning it off resumes', async ({ page }) => {
  await page.goto(home);
  const scene = page.locator('.hero site-scene');
  await expect(scene).toHaveAttribute('data-playing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(scene).not.toHaveAttribute('data-playing');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(scene).toHaveAttribute('data-playing');
});

test('a scene off-screen or in a hidden tab pauses', async ({ page }) => {
  await page.goto(home);
  const scene = page.locator('.hero site-scene');
  await expect(scene).toHaveAttribute('data-playing');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(scene).not.toHaveAttribute('data-playing');
});

test('back and forth ten times: one canvas, no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(home);
  for (let i = 0; i < 10; i++) {
    await expect(page.locator('.hero site-scene')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('.hero site-scene canvas')).toHaveCount(1);
    await page.goto(contact);
    await page.goBack();
  }
  expect(errors).toEqual([]);
});

test('the reader can pause and resume the hero light', async ({ page }) => {
  await page.goto(home);
  const scene = page.locator('.hero site-scene');
  await expect(scene).toHaveAttribute('data-playing');
  await page.getByRole('button', { name: s.pause }).click();
  await expect(scene).not.toHaveAttribute('data-playing');
  await page.getByRole('button', { name: s.play }).click();
  await expect(scene).toHaveAttribute('data-playing');
});
