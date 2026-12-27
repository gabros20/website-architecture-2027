// Language metadata: self-canonical, reciprocal absolute alternates with x-default, localized navigation,
// and a language switch from a case study that lands on its twin.
import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { content, routes, site } from './helpers.ts';
import { absolute, pathFor } from '../../lib/routes.ts';

for (const entry of routes.entries) {
  test(`${entry.path}: canonical, alternates and navigation`, async ({ page }) => {
    await page.goto(entry.path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', absolute(site.origin, entry.path));
    for (const [locale, path] of Object.entries(entry.alternates)) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${locale}"]`)).toHaveAttribute('href', absolute(site.origin, path));
    }
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute('href', absolute(site.origin, entry.alternates[site.defaultLocale]));
    // One navigation definition, one label per language
    const nav = page.getByRole('navigation', { name: content.strings[entry.locale].mainNav });
    for (const item of content.nav.items) {
      await expect(nav.getByRole('link', { name: item.label[entry.locale], exact: true })).toHaveAttribute('href', pathFor(routes, item.route, entry.locale));
    }
  });
}

test('a shared link shows a picture of the page, at the size that every app takes', async ({ page, request }) => {
  for (const entry of routes.entries) {
    await page.goto(entry.path);
    const meta = (name: string) => page.locator(`meta[property="og:image${name}"]`);
    const address = new URL((await meta('').getAttribute('content'))!);
    expect(address.origin, entry.path).toBe(site.origin);
    const picture = await request.get(address.pathname);
    expect(picture.headers()['content-type'], entry.path).toBe('image/jpeg');
    const { width, height } = await sharp(await picture.body()).metadata();
    expect([width, height], entry.path).toEqual([1200, 630]);
    await expect(meta(':width')).toHaveAttribute('content', '1200');
    await expect(meta(':alt')).toHaveAttribute('content', /\S/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  }
});

test('switching language from a case study opens its twin with matching metadata', async ({ page }) => {
  const hu = routes.entries.find((e) => e.kind === 'work' && e.locale === 'hu')!;
  await page.goto(hu.path);
  await page.getByRole('navigation', { name: content.strings.hu.languageSwitch }).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${hu.alternates.en}$`));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('link[rel="alternate"][hreflang="hu"]')).toHaveAttribute('href', absolute(site.origin, hu.path));
});
