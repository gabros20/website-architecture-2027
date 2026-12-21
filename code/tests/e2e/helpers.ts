import { readFileSync, existsSync } from 'node:fs';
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
export const sample = (template: string, locale = 'hu') => byTemplate(template).find((e) => e.locale === locale &&
  (template !== 'content' || e.key === 'page:work') && (template !== 'case-study' || e.key === 'work:astro'))!; // rung 2 carries the interaction-tier scene

/** Waits until every finite animation on the page (entrances, reveals) has finished, e.g. before measuring contrast. */
export async function motionSettled(page: import('@playwright/test').Page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().endTime !== Infinity)
    .map((a) => a.finished.catch(() => {}))));
}
