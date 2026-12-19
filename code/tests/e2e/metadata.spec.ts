// Language metadata: self-canonical, reciprocal absolute alternates with x-default, localized navigation,
// and a language switch from a case study that lands on its twin.
import { test, expect } from '@playwright/test';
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

test('switching language from a case study opens its twin with matching metadata', async ({ page }) => {
  const hu = routes.entries.find((e) => e.kind === 'work' && e.locale === 'hu')!;
  await page.goto(hu.path);
  await page.getByRole('navigation', { name: content.strings.hu.languageSwitch }).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${hu.alternates.en}$`));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('link[rel="alternate"][hreflang="hu"]')).toHaveAttribute('href', absolute(site.origin, hu.path));
});
