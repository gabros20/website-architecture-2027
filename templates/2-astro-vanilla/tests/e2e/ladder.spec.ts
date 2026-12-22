// The `ladder` and `multiply` sections on the home page: keyboard, no JavaScript, reduced motion, no horizontal
// overflow. Rungs are listed top first: nth(0) is rung 5 (full-stack), nth(5) is rung 0 (one .html file).
// Questions point at rungs 5, 4, 3, 2 and 1 in order; every No leads to rung 0.
import { expect, test } from '@playwright/test';
import { content, sample } from './helpers.ts';

const home = sample('home').path;
const reset = (content.pages.find((p) => p.key === 'home')!.locales.hu.sections.find((x) => x.type === 'ladder') as { reset: string }).reset;

// The rungs' fill is a 0.2s transition, and the page's own arrival can start one too. Read a resting colour only
// once no CSS transition is running, or the "rest" value is a mid-fade colour and later comparisons flake.
async function settled<T>(page: import('@playwright/test').Page, read: () => Promise<T>): Promise<T> {
  await page.waitForFunction(() => !document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
  return read();
}

test.describe('ladder', () => {
  test('keyboard: arrows answer, the first Yes fills its rung, Enter does not reload, reset clears', async ({ page }) => {
    await page.goto(home);
    const ladder = page.locator('.ladder');
    await ladder.scrollIntoViewIfNeeded();
    const bg = (n: number) => ladder.locator('.rung').nth(n).locator('a').evaluate((a) => getComputedStyle(a).backgroundColor);
    const rest = await settled(page, () => bg(0));

    // Q1: tab into the group, choose No with the arrow key; Q2 undims.
    await ladder.locator('.q:nth-child(1) .yes').focus();
    await page.keyboard.press('ArrowDown');
    await expect(ladder.locator('.q:nth-child(1) .no')).toBeChecked();
    const colour = (n: number) => ladder.locator(`.q:nth-child(${n}) legend`).evaluate((l) => getComputedStyle(l).color);
    await expect.poll(() => colour(2)).toBe(await colour(1));

    // Q2: Yes fills the rung of its work (the second question points at rung 4, the framework app: nth(1)).
    await ladder.locator('.q:nth-child(2) .yes').focus();
    await page.keyboard.press('Space');
    await expect(ladder.locator('.q:nth-child(2) .yes')).toBeChecked();
    await expect.poll(() => bg(1)).not.toBe(rest);
    expect(await bg(0)).toBe(rest);
    expect(await bg(2)).toBe(rest);

    // Enter in the form must not submit it (no reload, no query string).
    await page.keyboard.press('Enter');
    expect(page.url().endsWith(home)).toBe(true);
    await expect(ladder.locator('.q:nth-child(2) .yes')).toBeChecked();

    // The Yes label names its result in words.
    await expect(ladder.locator('.q:nth-child(2) label').first()).toContainText(/Framework-alkalmazás/);

    // Reset clears every answer and every fill.
    await ladder.getByRole('button', { name: reset }).click();
    await expect(ladder.locator('input:checked')).toHaveCount(0);
    await expect.poll(() => bg(1)).toBe(rest);
  });

  test('all No picks the "otherwise" rung; the first Yes wins over a later Yes', async ({ page }) => {
    await page.goto(home);
    const ladder = page.locator('.ladder');
    const bg = (n: number) => ladder.locator('.rung').nth(n).locator('a').evaluate((a) => getComputedStyle(a).backgroundColor);
    const rest = await settled(page, () => bg(0));
    for (let q = 1; q <= 5; q++) await ladder.locator(`.q:nth-child(${q}) .no`).check();
    await expect.poll(() => bg(5)).not.toBe(rest); // every No: rung 0, the last item
    await ladder.locator('.q:nth-child(2) .yes').check();
    await ladder.locator('.q:nth-child(1) .yes').check();
    await expect.poll(() => bg(0)).not.toBe(rest); // question 1 points at rung 5, the top item
    await expect.poll(() => bg(1)).toBe(rest); // the fill fades out over 0.2s
    await expect.poll(() => bg(5)).toBe(rest);
  });

  test('works with JavaScript off: every rung is a link, answers still fill', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(home);
    const ladder = page.locator('.ladder');
    await expect(ladder.locator('.rung a[href]')).toHaveCount(6);
    await ladder.locator('.q:nth-child(1) .yes').check();
    const top = await ladder.locator('.rung').first().locator('a').evaluate((a) => getComputedStyle(a).backgroundColor);
    const mid = await ladder.locator('.rung').nth(1).locator('a').evaluate((a) => getComputedStyle(a).backgroundColor);
    expect(top).not.toBe(mid);
    await context.close();
  });

  test('reduced motion: no transition on the fill', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(home);
    const duration = await page.locator('.ladder .rung a').first().evaluate((a) => getComputedStyle(a).transitionDuration);
    expect(parseFloat(duration)).toBeLessThan(0.001); // the site's reduced-motion reset rounds to 1e-5s
    await context.close();
  });
});

test.describe('multiply', () => {
  test('draws pages × languages glyphs, hidden from assistive technology', async ({ page }) => {
    await page.goto(home);
    const section = page.locator('.multiply');
    await expect(section.locator('.pages .glyph')).toHaveCount(80);
    await expect(section.locator('.one .glyph')).toHaveCount(1);
    await expect(section.locator('.pages')).toHaveAttribute('aria-hidden', 'true');
  });

  test('reduced motion and no JavaScript show the end state: every mark fully drawn', async ({ browser }) => {
    for (const options of [{ reducedMotion: 'reduce' as const }, { javaScriptEnabled: false }]) {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      await page.goto(home);
      const section = page.locator('.multiply');
      await section.scrollIntoViewIfNeeded();
      const transforms = await section.locator('.glyph').evaluateAll((els) => els.map((e) => getComputedStyle(e, '::after').transform));
      expect(new Set(transforms)).toEqual(new Set(['none']));
      await context.close();
    }
  });

  test('marks land in reading order while scrolling (where scroll timelines exist)', async ({ page }) => {
    await page.goto(home);
    const supported = await page.evaluate(() => CSS.supports('animation-timeline: view()'));
    test.skip(!supported, 'no scroll-driven animation in this browser');
    const section = page.locator('.multiply');
    await section.scrollIntoViewIfNeeded();
    const scale = (i: number) => section.locator('.pages .glyph').nth(i).evaluate((e) => new DOMMatrix(getComputedStyle(e, '::after').transform).a);
    // Park the section high in the viewport: the first glyph is complete before the last.
    await section.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight * 0.1));
    await expect.poll(async () => (await scale(0)) >= (await scale(79))).toBe(true);
  });
});

for (const width of [320, 1280]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(home);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide).toBeLessThanOrEqual(0);
    for (const cls of ['ladder', 'multiply']) {
      const bad = await page.locator(`.${cls}`).evaluate((root) =>
        [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < -0.5; }).length);
      expect(bad, cls).toBe(0);
    }
  });
}
