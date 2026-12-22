// The route map: a pure function from validated content to every public URL.
// getStaticPaths, navigation, canonical and hreflang links, the language switcher, sitemaps and llms.txt
// all read this map. Nobody builds a URL by replacing a language prefix in a string.
import type { Content } from './content.ts';
import { isPublic, workLocales } from './content.ts';

export type Template = 'home' | 'content' | 'contact' | 'case-study';

export type RouteEntry = {
  /** `page:<key>` or `work:<id>`: the stable, language-independent key content refers to. */
  key: string;
  kind: 'page' | 'work';
  id: string;
  locale: string;
  path: string;
  title: string;
  template: Template;
  /** Paths of this item in every language it exists in, including this one. */
  alternates: Record<string, string>;
};

export type RouteMap = {
  entries: RouteEntry[];
  byKey: Map<string, Map<string, RouteEntry>>;
  trailingSlash: 'always' | 'never';
  locales: string[];
  defaultLocale: string;
};

export function joinPath(segments: string[], trailingSlash: 'always' | 'never'): string {
  const p = '/' + segments.filter(Boolean).join('/');
  if (trailingSlash === 'always') return p.endsWith('/') ? p : `${p}/`;
  return p;
}

export function buildRoutes(content: Content, opts: { includeDrafts?: boolean } = {}): RouteMap {
  const { site } = content;
  const ts = site.trailingSlash;
  const entries: RouteEntry[] = [];

  for (const page of content.pages) {
    const key = `page:${page.key}`;
    const template = (site.templates[key] ?? 'content') as Template;
    const alternates: Record<string, string> = {};
    for (const locale of site.locales) {
      const p = page.locales[locale];
      if (p) alternates[locale] = joinPath([locale, p.slug], ts);
    }
    for (const locale of Object.keys(alternates)) {
      entries.push({ key, kind: 'page', id: page.key, locale, path: alternates[locale], title: page.locales[locale].title, template, alternates });
    }
  }

  for (const work of content.works) {
    if (!isPublic(work, opts.includeDrafts ?? false)) continue;
    const key = `work:${work.id}`;
    const alternates: Record<string, string> = {};
    for (const locale of workLocales(work, site)) {
      const prose = work.prose[locale];
      const segment = site.segments.work?.[locale];
      if (prose && segment) alternates[locale] = joinPath([locale, segment, prose.slug], ts);
    }
    for (const locale of Object.keys(alternates)) {
      entries.push({ key, kind: 'work', id: work.id, locale, path: alternates[locale], title: work.prose[locale].title, template: 'case-study', alternates });
    }
  }

  const byKey = new Map<string, Map<string, RouteEntry>>();
  for (const e of entries) {
    if (!byKey.has(e.key)) byKey.set(e.key, new Map());
    byKey.get(e.key)!.set(e.locale, e);
  }
  return { entries, byKey, trailingSlash: ts, locales: site.locales, defaultLocale: site.defaultLocale };
}

/** Path of a route key in a language. Throws on unknown keys: a broken link must fail the build. */
export function pathFor(map: RouteMap, key: string, locale: string): string {
  const e = map.byKey.get(key)?.get(locale);
  if (!e) throw new Error(`No route for ${key} in ${locale}`);
  return e.path;
}

export function hasRoute(map: RouteMap, key: string, locale: string): boolean {
  return !!map.byKey.get(key)?.get(locale);
}

/**
 * Where the language switcher points from `entry` to `target`: the twin if it exists,
 * otherwise the target language's work index (for opted-out case studies), otherwise its home page.
 */
export function switchTarget(map: RouteMap, entry: Pick<RouteEntry, 'key' | 'kind'>, target: string): string {
  const twin = map.byKey.get(entry.key)?.get(target);
  if (twin) return twin.path;
  if (entry.kind === 'work' && hasRoute(map, 'page:work', target)) return pathFor(map, 'page:work', target);
  return pathFor(map, 'page:home', target);
}

/** Absolute URL for canonical, hreflang, sitemaps and llms.txt. */
export function absolute(origin: string, path: string): string {
  return new URL(path, origin + '/').href;
}

/** URL of the Markdown twin of a page: /hu/kapcsolat/ → /hu/kapcsolat.md, /hu/ → /hu/index.md */
export function markdownTwinPath(path: string): string {
  const trimmed = path.replace(/\/$/, '');
  return trimmed.split('/').length <= 2 ? `${trimmed}/index.md` : `${trimmed}.md`;
}
