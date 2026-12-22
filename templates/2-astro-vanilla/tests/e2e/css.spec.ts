import { test, expect } from '@playwright/test';
import { homeHas, sample } from './helpers.ts';

// Keep the layer order, media queries and fluid min()/clamp() tier. Remove newer features
// from the actual minified stylesheets, including inline styles and rules nested in layers.
function useBaseStyles() {
  function strip(sheet: CSSStyleSheet | CSSGroupingRule) {
    for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
      const rule = sheet.cssRules[i];
      if (rule instanceof CSSContainerRule || rule instanceof CSSPropertyRule ||
          (rule instanceof CSSSupportsRule && /cq|[sld]vh|oklch|overflow|animation-timeline/.test(rule.conditionText))) {
        sheet.deleteRule(i);
      } else if (rule instanceof CSSStyleRule) {
        rule.style.removeProperty('container-type');
      } else if (rule instanceof CSSGroupingRule) strip(rule);
    }
  }
  for (const sheet of document.styleSheets) strip(sheet);
}

function luminance(rgb: string) {
  expect(rgb).toMatch(/^rgb\(/); // opaque sRGB, no transparent background or OKLCH
  const [r, g, b] = rgb.match(/\d+/g)!.map(Number).map((n) => n / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const template of ['home', 'contact']) {
  test(`${template} stays readable without modern CSS enhancements`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(sample(template).path);
    if (template === 'home' && homeHas('path')) await expect(page.locator('.path site-pin')).toHaveAttribute('data-ready');
    await page.evaluate(useBaseStyles);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.brand svg')).toHaveCSS('width', '24px');
    await expect(page.locator('.site-header ul')).toHaveCSS('gap', '8px');
    if (template === 'home') {
      if (homeHas('marquee')) await expect(page.locator('.marquee').first()).toHaveCSS('overflow', 'hidden');
      if (homeHas('path')) {
        await expect(page.locator('.path site-pin > [data-pin-stage]')).toHaveCSS('position', 'static');
        await expect(page.locator('.path site-pin > [data-pin-stage]')).toHaveCSS('clip-path', 'none');
      }
      if (homeHas('rail')) await expect(page.locator('.rail .track')).toHaveCSS('overflow-x', 'auto');
      if (homeHas('cta')) await expect(page.locator('.invite h2')).toHaveCSS('font-size', '34px');
    }
    for (const selector of template === 'home' && homeHas('statement') ? ['body', '.statement'] : ['body']) {
      const [ink, paper] = await page.locator(selector).evaluate((el) => {
        const style = getComputedStyle(el);
        return [style.color, style.backgroundColor];
      });
      const [dark, light] = [luminance(ink), luminance(paper)].sort((a, b) => a - b);
      expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const size = await page.locator('h1').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeGreaterThan(width === 320 ? 40 : 80);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
