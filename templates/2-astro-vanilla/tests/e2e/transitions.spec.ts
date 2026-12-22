// Cross-document view transitions run on every link navigation, not some of them. A missing transition makes
// the next page swap in hard and its entrances look different each time (lib/view-transition.ts).
import { test, expect, type Page } from '@playwright/test';
import { routes, sample } from './helpers.ts';

/** Records, per page shown, whether it arrived with a view transition ('Y') or without ('n'). */
async function recordReveals(page: Page) {
  await page.addInitScript(() =>
    addEventListener('pagereveal', (e) => {
      sessionStorage.vt = (sessionStorage.vt ?? '') + ((e as Event & { viewTransition: unknown }).viewTransition ? 'Y' : 'n');
    }),
  );
}

/** Clicks between home and the work index through the header, `times` times; returns the reveal record. */
async function shuttle(page: Page, times: number) {
  const home = sample('home').path;
  const work = sample('content').path; // the work index, linked from the header
  await page.goto(home);
  // pagereveal can fire after load: wait for the first page's record before clearing it.
  await page.waitForFunction(() => sessionStorage.vt !== undefined);
  await page.evaluate(() => (sessionStorage.vt = ''));
  for (let i = 0; i < times; i++) {
    const href = i % 2 ? home : work;
    await page.locator(`header a[href="${href}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await page.waitForTimeout(400); // let the transition finish before the next click
  }
  return page.evaluate(() => sessionStorage.vt as string);
}

test('12 header-link navigations: every one runs a view transition', async ({ page }) => {
  await recordReveals(page);
  expect(await shuttle(page, 12)).toBe('Y'.repeat(12));
});

test('with reduced motion no navigation runs a view transition', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await recordReveals(page);
  expect(await shuttle(page, 4)).toBe('n'.repeat(4));
  await context.close();
});

for (const entry of routes.entries) {
  test(`${entry.path}: the opt-in is inline in <head>, before any stylesheet`, async ({ request }) => {
    const html = await (await request.get(entry.path)).text();
    const head = html.slice(0, html.indexOf('</head>'));
    const optIn = head.indexOf('<style>@view-transition{navigation:auto}');
    expect(optIn, 'inline opt-in missing').toBeGreaterThan(-1);
    const firstSheet = head.indexOf('<link rel="stylesheet"');
    if (firstSheet > -1) expect(optIn).toBeLessThan(firstSheet);
  });
}
