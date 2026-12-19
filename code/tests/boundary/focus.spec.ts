// The scene canvas crops like its poster: object-fit: cover anchored at the focal point from styles/focus.css.
// Each frame is screenshotted twice (poster, then the canvas drawn over it) and the two are compared pixel by pixel.
import { test, expect, type Page } from '@playwright/test';

type Case = { id: string; shape: string; x: number; y: number; position: string };

/** Mean absolute difference per channel (0..255) between two PNG screenshots, decoded in the page. */
async function meanDiff(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(async ([a64, b64]) => {
    const load = async (s: string) => createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
    const [ia, ib] = await Promise.all([load(a64), load(b64)]);
    const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
    const px = (img: ImageBitmap) => {
      const c = new OffscreenCanvas(w, h);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, w, h).data;
    };
    const [pa, pb] = [px(ia), px(ib)];
    let sum = 0;
    for (let i = 0; i < pa.length; i += 4) sum += Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]);
    return sum / (w * h * 3);
  }, [a.toString('base64'), b.toString('base64')]);
}

test('canvas and poster crop around the same focal point', async ({ page }) => {
  await page.goto('/tests/boundary/focus.html');
  const handle = await page.waitForFunction(() => (window as unknown as { __focus?: unknown }).__focus);
  const result = await handle.jsonValue() as Case[] | { error: string };
  test.skip('error' in result && /webgl/i.test(result.error), 'no WebGL 2 in this browser');
  if ('error' in result) throw new Error(result.error);

  const shots: Record<string, Buffer> = {};
  for (const c of result) {
    expect(c.position, `object-position of ${c.shape} ${c.x}/${c.y}`).toBe(`${c.x}% ${c.y}%`);
    const frame = page.locator(`#${c.id}`);
    const poster = await frame.screenshot();
    await frame.evaluate((el) => { el.dataset.show = 'canvas'; });
    const canvas = await frame.screenshot();
    shots[c.id] = poster;
    const diff = await meanDiff(page, poster, canvas);
    expect(diff, `${c.shape} ${c.x}% ${c.y}%: canvas differs from poster by ${diff.toFixed(1)}/255`).toBeLessThan(6);
  }
  // The metric can tell crops apart: different focal points on the same frame differ by more than 10/255 (about
  // 12-17 in Chromium), while a poster and its canvas stay under 6 (about 2-4). A canvas cropped at the centre, as
  // the shader did before uFocus, fails the check above.
  for (const [a, b] of [['f0', 'f1'], ['f0', 'f2'], ['f3', 'f5'], ['f3', 'f4']]) {
    const apart = await meanDiff(page, shots[a], shots[b]);
    expect(apart, `${a} vs ${b} crops differ by ${apart.toFixed(1)}/255`).toBeGreaterThan(10);
  }
});
