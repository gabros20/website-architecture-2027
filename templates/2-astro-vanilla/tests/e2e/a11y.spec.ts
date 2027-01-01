// Accessibility on every template: axe (WCAG 2.2 AA rules), 320 px width without horizontal scrolling or clipped
// text, keyboard reachability with visible focus, and the skip link.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { routes, motionSettled } from './helpers.ts';

const one = (t: string, l: string) => routes.entries.find((e) => e.template === t && e.locale === l)!.path;
const pages = routes.entries.map((e) => e.path).concat(['/hu/nincs/', '/en/nope/']);

for (const path of pages) {
  test(`${path}: axe finds no violations`, async ({ page }) => {
    await page.goto(path);
    await page.mouse.wheel(0, 20000); // reveal everything
    await page.waitForTimeout(100);
    await motionSettled(page);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });

  // Text at twice its size, as somebody can set it in the browser. Sizes in pixels wouldn't follow.
  test(`${path}: text at twice its size stays inside of the page`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto(path);
    const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main p')!).fontSize));
    const before = await size();
    await page.evaluate(() => void (document.documentElement.style.fontSize = '200%'));
    expect(await size()).toBeGreaterThan(before * 1.5);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  for (const width of [320, 768, 1280, 1920]) {
    test(`${path}: ${width} px wide without horizontal scrolling`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}

test('keyboard: the skip link comes first and focus moves through the page without getting trapped', async ({ page }) => {
  await page.goto(one('case-study', 'hu'));
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const seen: string[] = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const desc = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return 'body';
      const style = getComputedStyle(el);
      return `${el.tagName}:${el.textContent?.trim().slice(0, 20)}:${style.outlineStyle !== 'none' || style.boxShadow !== 'none'}`;
    });
    seen.push(desc);
    if (desc === 'body') break;
  }
  expect(new Set(seen).size).toBeGreaterThan(3);
  for (const d of seen.filter((x) => x !== 'body')) expect(d.endsWith(':true'), `visible focus on ${d}`).toBe(true);
});

test('long Hungarian and German words cannot widen the home page at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto(one('home', 'hu'));
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelector('.hero h1 .word')!.textContent = 'Megszentségteleníthetetlenségeskedéseitekért';
    document.querySelector('.story h2')!.textContent = 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen';
    document.querySelector('.story p')!.textContent = 'Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz';
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
