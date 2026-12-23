// Content rules that schemas alone cannot express: translations, slugs, structure parity, themes, alt text.
// Each issue names the file (and key) so an agent can fix it without searching.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Content, Issue } from './content.ts';
import { workLocales } from './content.ts';
import type { RouteMap } from './routes.ts';
import { checkRefs } from './refs.ts';
import { translationStatus } from './i18n.ts';

type Opts = { release?: boolean };

export function themesDefined(root: string): Set<string> {
  const file = join(root, 'styles', 'themes.css');
  if (!existsSync(file)) return new Set();
  return new Set([...readFileSync(file, 'utf8').matchAll(/\[data-theme="([a-z0-9-]+)"\]/g)].map((m) => m[1]));
}

function localizedComplete(value: Record<string, string>, locales: string[], file: string, where: string, issues: Issue[]) {
  for (const l of locales) {
    if (!value[l]?.trim()) issues.push({ level: 'error', file, message: `missing ${l} translation for ${where}` });
  }
}

export function checkContent(content: Content, routes: RouteMap, opts: Opts = {}): Issue[] {
  const issues: Issue[] = [];
  const { site } = content;
  const err = (file: string, message: string) => issues.push({ level: 'error', file, message });

  // Interface strings: identical key sets.
  const [first, ...rest] = site.locales;
  const base = new Set(Object.keys(content.strings[first] ?? {}));
  for (const l of rest) {
    const keys = new Set(Object.keys(content.strings[l] ?? {}));
    for (const k of base) if (!keys.has(k)) err(`content/i18n/${l}.json`, `missing translation for interface string "${k}"`);
    for (const k of keys) if (!base.has(k)) err(`content/i18n/${first}.json`, `missing translation for interface string "${k}"`);
  }

  // Shared items: every localized field in every language.
  content.nav.items.forEach((i, n) => localizedComplete(i.label, site.locales, 'content/shared/nav.json', `items[${n}].label`, issues));
  content.footer.links.forEach((i, n) => localizedComplete(i.label, site.locales, 'content/shared/footer.json', `links[${n}].label`, issues));
  content.footer.links.forEach((i, n) => 'url' in i && typeof i.url !== 'string' && localizedComplete(i.url, site.locales, 'content/shared/footer.json', `links[${n}].url`, issues));
  localizedComplete(content.footer.note, site.locales, 'content/shared/footer.json', 'note', issues);
  for (const c of content.ctas.items) for (const f of ['heading', 'text', 'label'] as const) localizedComplete(c[f], site.locales, 'content/shared/ctas.json', `${c.id}.${f}`, issues);
  for (const s of content.services.items) localizedComplete(s.name, site.locales, 'content/shared/services.json', `${s.id}.name`, issues);
  // The origin goes into canonical links, sitemaps and llms.txt: a placeholder must not ship.
  if (opts.release && /(\.example|\.invalid|\.test|\.localhost|localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(site.origin).host)) {
    err('content/site.json', `origin "${site.origin}" is a placeholder: set the real production origin before a release`);
  }
  localizedComplete(site.name, site.locales, 'content/site.json', 'name', issues);
  localizedComplete(site.localeNames, site.locales, 'content/site.json', 'localeNames', issues);

  // Required pages in every language; the work index slug matches the work segment.
  for (const key of site.requiredPages) {
    const page = content.pages.find((p) => p.key === key);
    for (const l of site.locales) {
      if (!page?.locales[l]) err(`content/pages/${key}/${l}.json`, `required page "${key}" is missing in ${l}`);
    }
  }
  const workIndex = content.pages.find((p) => p.key === 'work');
  for (const l of site.locales) {
    const seg = site.segments.work?.[l];
    if (!seg) err('content/site.json', `segments.work has no ${l} value`);
    const p = workIndex?.locales[l];
    if (p && seg && p.slug !== seg) err(p.file, `slug "${p.slug}" must equal segments.work.${l} ("${seg}")`);
  }

  // Case studies: every language unless explicitly opted out.
  const themes = themesDefined(content.root);
  for (const w of content.works) {
    const locales = workLocales(w, site);
    for (const l of locales) {
      if (!site.locales.includes(l)) err(`${w.dir}/meta.json`, `locales lists unknown language "${l}"`);
      else if (!w.prose[l]) err(`${w.dir}/${l}.mdx`, `missing ${l} translation of work "${w.id}" (opt out with "locales" in meta.json)`);
    }
    for (const l of Object.keys(w.prose)) {
      if (!locales.includes(l)) err(w.prose[l].file, `language file present but "${l}" is not in meta.json locales`);
    }
    if (!locales.includes(w.meta.sourceLocale)) err(`${w.dir}/meta.json`, `sourceLocale "${w.meta.sourceLocale}" is not one of its locales`);
    if (themes.size && !themes.has(w.meta.theme)) err(`${w.dir}/meta.json`, `unknown theme "${w.meta.theme}" (defined: ${[...themes].join(', ')})`);
  }

  // Slugs: unique per language after normalising case and trailing slash, across pages and works.
  const seen = new Map<string, string>();
  const slugFiles: Array<{ locale: string; path: string; file: string }> = [];
  for (const p of content.pages) for (const [l, page] of Object.entries(p.locales)) slugFiles.push({ locale: l, path: `${l}/${page.slug}`, file: page.file });
  for (const w of content.works) for (const [l, prose] of Object.entries(w.prose)) slugFiles.push({ locale: l, path: `${l}/${site.segments.work?.[l]}/${prose.slug}`, file: prose.file });
  for (const s of slugFiles) {
    const norm = s.path.toLowerCase().replace(/\/+$/, '');
    const prev = seen.get(norm);
    if (prev) err(s.file, `duplicate slug in ${s.locale}: same URL as ${prev}`);
    else seen.set(norm, s.file);
  }

  // Structure parity between the language files of a page.
  for (const p of content.pages) {
    // Compare each translation with the source language, so the error names the file that drifted.
    const refLocale = p.locales[site.sourceLocale] ? site.sourceLocale : Object.keys(p.locales)[0];
    const ref = p.locales[refLocale];
    if (!ref || Object.keys(p.locales).length < 2) continue;
    const sig = (page: typeof ref) => page.sections.map((s) => `${s.id}:${s.type}`).join(' | ');
    for (const [l, page] of Object.entries(p.locales).filter(([l]) => l !== refLocale)) {
      if (page.parity === false || ref.parity === false) continue;
      if (sig(page) !== sig(ref)) {
        err(page.file, `structure parity: sections differ from ${refLocale}.json\n      ${refLocale}: ${sig(ref)}\n      ${l}: ${sig(page)}`);
      }
    }
  }

  // Alt text: every image referenced by published content has an alt entry per language.
  for (const m of content.media.items) {
    if (m.kind !== 'image') continue;
    for (const l of site.locales) if (!(l in m.alt)) err('content/media.json', `${m.id}: missing alt.${l} (use "" only for decorative images)`);
  }

  issues.push(...checkRefs(content, routes));

  // Translations: missing ones fail; stale ones warn, and fail in release mode.
  for (const t of translationStatus(content)) {
    if (t.state === 'missing') err(t.file, `missing ${t.locale} translation of ${t.item}`);
    if (t.state === 'stale') {
      issues.push({ level: opts.release ? 'error' : 'warning', file: t.file, message: `stale translation of ${t.item}: source changed since the last pnpm i18n:lock` });
    }
  }
  return issues;
}
