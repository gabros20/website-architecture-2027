// The Content Security Policy Astro writes into each page holds: no violations on load, on scroll or after a
// scene starts. A violation usually means an inline style or script slipped in without a hash.
import { test, expect } from '@playwright/test';
import { routes, content } from './helpers.ts';

for (const entry of routes.entries) {
  test(`${entry.path}: no CSP violations`, async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __csp: string[] }).__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    await page.goto(entry.path);
    await expect(page.locator('meta[http-equiv="content-security-policy"]')).toHaveCount(1);
    await page.mouse.wheel(0, 20000);
    const start = page.getByRole('button', { name: content.strings[entry.locale].sceneStart });
    if (await start.count()) {
      await start.click();
      await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
    }
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  });

  // A policy in a <meta> covers only what comes after it, so nothing but the charset may precede it
  // (astro.config.ts moves Astro's tag there).
  test(`${entry.path}: the CSP comes before every style, script and link`, async ({ request }) => {
    const html = await (await request.get(entry.path)).text();
    const head = html.slice(html.indexOf('<head>') + '<head>'.length, html.indexOf('</head>'));
    expect(head).toMatch(/^<meta charset="utf-8"><meta http-equiv="content-security-policy" /);
  });
}
