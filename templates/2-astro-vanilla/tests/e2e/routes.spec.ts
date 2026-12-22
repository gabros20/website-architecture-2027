// Every route without JavaScript: expected status, language and heading; the root redirects; unknown URLs 404;
// every internal link on every page resolves.
import { test, expect } from '@playwright/test';
import { routes, sample, site } from './helpers.ts';
import { markdownTwinPath } from '../../lib/routes.ts';

test.use({ javaScriptEnabled: false });

for (const entry of routes.entries) {
  test(`${entry.path} renders without JavaScript`, async ({ page }) => {
    const res = await page.goto(entry.path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', entry.locale);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main')).toBeVisible();
  });
}

test('the root redirects to the default language with HTTP 302', async ({ request }) => {
  const res = await request.get('/', { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toBe(`/${site.defaultLocale}/`);
});

for (const locale of site.locales) {
  test(`an unknown URL under /${locale}/ returns 404 with the ${locale} page`, async ({ page }) => {
    const res = await page.goto(`/${locale}/nincs-ilyen-oldal/`);
    expect(res?.status()).toBe(404);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  });
}

test('every internal link on every page resolves', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const entry of routes.entries) {
    await page.goto(entry.path);
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    for (const h of hrefs) seen.add(h.split('#')[0]);
  }
  for (const href of seen) {
    const res = await request.get(href, { maxRedirects: 0 });
    expect(res.status(), href).toBe(200);
  }
});

test('Markdown twins, llms.txt, sitemaps and robots.txt are served and point at real pages', async ({ request }) => {
  const twin = await request.get(markdownTwinPath(sample('contact').path));
  expect(twin.status()).toBe(200);
  expect(await twin.text()).toMatch(/^# /);
  const llms = await (await request.get('/llms.txt')).text();
  for (const e of routes.entries) expect(llms).toContain(e.title);
  for (const locale of site.locales) {
    const xml = await (await request.get(`/sitemap-${locale}.xml`)).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    expect(locs.sort()).toEqual(routes.entries.filter((e) => e.locale === locale).map((e) => e.path).sort());
    for (const p of locs) expect((await request.get(p)).status(), p).toBe(200);
  }
  expect(await (await request.get('/robots.txt')).text()).toContain(`${site.origin}/sitemap.xml`);
});
