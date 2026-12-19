// The Astro side of the content model: one validated Content object and one route map for the whole build,
// both from the framework-free lib/. Everything in src/ reads them from here.
import { loadContentOrThrow } from '../../lib/content.ts';
import { buildRoutes, type RouteEntry } from '../../lib/routes.ts';

export const content = loadContentOrThrow();
/** Drafts build only on preview deployments (PUBLIC_PREVIEW=1). */
export const includeDrafts = import.meta.env.PUBLIC_PREVIEW === '1';
export const routes = buildRoutes(content, { includeDrafts });
export const site = content.site;

/** Interface string; a missing key is a build error, never a silent fallback. */
export function t(locale: string, key: string): string {
  const value = content.strings[locale]?.[key];
  if (value === undefined) throw new Error(`Missing interface string "${key}" for ${locale}`);
  return value;
}

/** Localized field from a shared {hu, en} object; missing values fail the build. */
export function l(value: Record<string, string>, locale: string): string {
  const v = value[locale];
  if (v === undefined) throw new Error(`Missing ${locale} value in ${JSON.stringify(value)}`);
  return v;
}

export function localeFromPath(pathname: string): string {
  const first = pathname.split('/').filter(Boolean)[0];
  return site.locales.includes(first) ? first : site.defaultLocale;
}

export function routeFor(pathname: string): RouteEntry | undefined {
  const norm = pathname.endsWith('/') || site.trailingSlash === 'never' ? pathname : `${pathname}/`;
  return routes.entries.find((e) => e.path === norm);
}
