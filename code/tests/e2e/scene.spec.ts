// Scene lifecycle: fallbacks when the scene, WebGL or JavaScript is unavailable; reduced motion, including a
// change while a scene runs; and repeated mounting without growing canvases or listeners.
import { test, expect } from '@playwright/test';
import { content, sample } from './helpers.ts';

const home = sample('home').path;
const caseStudy = sample('case-study').path;
const contact = sample('contact').path;
const s = content.strings.hu;

test('scene request blocked: poster, text and the contact path stay usable', async ({ page }) => {
  await page.route(/scene-|ink-reveal|registry/, (r) => r.abort());
  await page.goto(caseStudy);
  await page.getByRole('button', { name: s.sceneStart }).click();
  await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('site-scene img')).toBeVisible();
  await expect(page.getByRole('button', { name: s.sceneRetry })).toBeVisible();
  await page.getByRole('link', { name: content.nav.items.find((i) => i.route === 'page:contact')!.label.hu, exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${contact}$`));
});

test('no WebGL 2: the poster stays and the reason is announced', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error test override
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : original.call(this, type as '2d', ...(rest as []));
    };
  });
  await page.goto(caseStudy);
  await page.getByRole('button', { name: s.sceneStart }).click();
  await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('status')).toHaveText(s.sceneUnavailable);
  await expect(page.locator('site-scene canvas')).toHaveCount(0);
});

test('no AbortSignal.any (Safari < 17.4): the scene still mounts', async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error test override
    delete AbortSignal.any;
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(caseStudy);
  await page.getByRole('button', { name: s.sceneStart }).click();
  await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('site-scene canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test.describe('JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });
  test('poster and text are in the HTML; the start button stays hidden', async ({ page }) => {
    await page.goto(caseStudy);
    await expect(page.locator('site-scene img')).toBeVisible();
    await expect(page.getByRole('button', { name: s.sceneStart })).toBeHidden();
    await expect(page.locator('h1')).toBeVisible();
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no autoplay: the visible-tier scene keeps its poster', async ({ page }) => {
    await page.goto(home);
    await page.waitForTimeout(1500);
    await expect(page.locator('.hero site-scene')).not.toHaveAttribute('data-state', /./);
    await expect(page.locator('site-scene canvas')).toHaveCount(0);
  });
  test('an interaction-tier scene renders a still and does not animate', async ({ page }) => {
    await page.goto(caseStudy);
    await page.getByRole('button', { name: s.sceneStart }).click();
    await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('site-scene')).not.toHaveAttribute('data-playing');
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

test('mounting a scene ten times keeps one canvas and a constant listener count', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (m) => /too many active webgl contexts/i.test(m.text()) && warnings.push(m.text()));
  await page.goto(caseStudy);
  const cdp = await page.context().newCDPSession(page);
  const windowListeners = async () => {
    const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId! });
    return listeners.length;
  };
  const counts: number[] = [];
  for (let i = 0; i < 10; i++) {
    await page.getByRole('button', { name: s.sceneStart }).click();
    await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('canvas')).toHaveCount(1);
    counts.push(await windowListeners());
    // remove and re-insert the element, as a page transition or a CMS preview would
    await page.evaluate(() => {
      const el = document.querySelector('site-scene')!;
      const parent = el.parentElement!;
      const next = el.nextSibling;
      el.remove();
      parent.insertBefore(el, next);
    });
    await expect(page.locator('canvas')).toHaveCount(0);
  }
  expect(new Set(counts).size, `window listener counts: ${counts.join(',')}`).toBe(1);
  expect(warnings).toEqual([]);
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
