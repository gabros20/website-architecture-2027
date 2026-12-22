import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadContentOrThrow } from '../../lib/content.ts';
import { buildRoutes } from '../../lib/routes.ts';

export const content = loadContentOrThrow();
export const routes = buildRoutes(content, { includeDrafts: process.env.PUBLIC_PREVIEW === '1' });
export const site = content.site;

/** Built chunks that are scene or engine code, from the bundle graph (written by the build). */
export function heavyAssets(): Record<string, string> {
  const f = '.astro/asset-classes.json';
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
}

export const byTemplate = (template: string) => routes.entries.filter((e) => e.template === template);
/** The work whose text has a scene behind a button: the scene tests need one. */
const withScene = content.works.find((w) => Object.values(w.prose).some((p) => readFileSync(join(content.root, p.file), 'utf8').includes('<Scene ')));
export const sample = (template: string, locale = 'hu') => byTemplate(template).find((e) => e.locale === locale &&
  (template !== 'content' || e.key === 'page:work') && (template !== 'case-study' || !withScene || e.id === withScene.id))!;
/** Whether the home page has a section of this type: some checks look at one. */
export const homeHas = (type: string) => content.pages.find((p) => p.key === 'home')!.locales.hu.sections.some((s) => s.type === type);

/** Waits until every finite animation on the page (entrances, reveals) has finished, e.g. before measuring contrast. */
export async function motionSettled(page: import('@playwright/test').Page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().endTime !== Infinity)
    .map((a) => a.finished.catch(() => {}))));
}
