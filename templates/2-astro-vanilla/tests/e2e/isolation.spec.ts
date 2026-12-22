// Asset isolation: pages fetch no scene or engine code they don't use; interaction-tier scenes fetch nothing
// until the button is pressed. Classes of chunks come from the bundle graph (.astro/asset-classes.json).
import { test, expect, type Page } from '@playwright/test';
import { heavyAssets, routes, sample, content } from './helpers.ts';

const heavy = heavyAssets();
test.beforeAll(() => expect(Object.keys(heavy).length, 'build wrote .astro/asset-classes.json').toBeGreaterThan(0));

function record(page: Page) {
  const fetched: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname.replace(/^\//, '');
    if (heavy[path]) fetched.push(`${path} (${heavy[path]})`);
  });
  return fetched;
}

/** Scenes a page's content loads on its own (visible tier), read from its sections. Everything else is off limits. */
function visibleScenes(key: string, locale: string): string[] {
  const page = content.pages.find((p) => `page:${p.key}` === key)?.locales[locale];
  return (page?.sections ?? []).flatMap((s) => {
    if (s.type === 'hero') return s.scene?.load === 'visible' ? [s.scene.id] : [];
    if (s.type === 'scene') return s.load === 'visible' ? [s.scene] : [];
    if (s.type === 'lab') return [s.effects[0].scene]; // the others load when chosen
    if (s.type === 'turntable') return ['chair-turn'];
    if (s.type === 'path') return [s.scene];
    return [];
  });
}

for (const entry of routes.entries) {
  const allowed = visibleScenes(entry.key, entry.locale);
  const scroll = entry.template === 'home' || allowed.length > 0;
  test(`${entry.path} fetches only the scene code its content names (${allowed.join(', ') || 'none'})`, async ({ page }) => {
    const fetched = record(page);
    await page.goto(entry.path, { waitUntil: 'networkidle' });
    if (scroll) for (let y = 0; y < 8; y++) { await page.mouse.wheel(0, 2500); await page.waitForTimeout(150); }
    else await page.mouse.wheel(0, 20000);
    await page.waitForTimeout(800);
    const stray = fetched.filter((f) => {
      const cls = f.slice(f.indexOf('(') + 1, -1);
      if (cls === 'engine:ogl' || cls === 'scene-registry') return allowed.length === 0;
      return !allowed.some((id) => cls.split('+').includes(`scene:${id}`));
    });
    expect(stray).toEqual([]);
  });
}

test('the case study fetches its scene only after the button is pressed', async ({ page }) => {
  const fetched = record(page);
  await page.goto(sample('case-study').path, { waitUntil: 'networkidle' });
  expect(fetched).toEqual([]);
  await page.getByRole('button', { name: content.strings.hu.sceneStart }).click();
  await expect(page.locator('site-scene')).toHaveAttribute('data-state', 'ready');
  expect(fetched.some((f) => f.includes('scene:ink-reveal'))).toBe(true);
});

test('the home page loads its visible-tier scene', async ({ page }) => {
  const fetched = record(page);
  await page.goto(sample('home').path);
  await expect(page.locator('.hero site-scene')).toHaveAttribute('data-state', 'ready');
  expect(fetched.some((f) => f.includes('scene:fluted-glass'))).toBe(true);
});
