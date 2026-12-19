// Translation status: missing and stale translations, based on the hash of the source-language file.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { stringify as stringifyYaml } from 'yaml';
import type { Content } from './content.ts';
import { splitFrontmatter, workLocales } from './content.ts';

export type TranslationState = { item: string; locale: string; file: string; source: string; state: 'ok' | 'missing' | 'stale' };

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);

/** Hash of a source file's meaning: everything except its own sourceHash field. */
export function sourceHashOf(path: string): string {
  const raw = readFileSync(path, 'utf8');
  if (path.endsWith('.json')) {
    const data = JSON.parse(raw);
    delete data.sourceHash;
    return sha(JSON.stringify(data));
  }
  const { data, body } = splitFrontmatter(raw);
  const fm = { ...(data as Record<string, unknown>) };
  delete fm.sourceHash;
  return sha(JSON.stringify(fm) + '\n' + body.trim());
}

function readStoredHash(path: string): string | undefined {
  const raw = readFileSync(path, 'utf8');
  if (path.endsWith('.json')) return JSON.parse(raw).sourceHash;
  return (splitFrontmatter(raw).data as { sourceHash?: string }).sourceHash;
}

export function translationStatus(content: Content): TranslationState[] {
  const out: TranslationState[] = [];
  const root = content.root;
  const check = (item: string, source: string, locale: string, file: string) => {
    const abs = join(root, file);
    if (!existsSync(abs)) return out.push({ item, locale, file, source, state: 'missing' });
    const stored = readStoredHash(abs);
    out.push({ item, locale, file, source, state: stored === sourceHashOf(join(root, source)) ? 'ok' : 'stale' });
  };
  for (const w of content.works) {
    const src = w.meta.sourceLocale;
    const srcFile = w.prose[src]?.file ?? `${w.dir}/${src}.mdx`;
    for (const locale of workLocales(w, content.site)) {
      if (locale === src) continue;
      check(`work:${w.id}`, srcFile, locale, w.prose[locale]?.file ?? `${w.dir}/${locale}.mdx`);
    }
  }
  for (const p of content.pages) {
    const src = content.site.sourceLocale;
    const srcFile = `content/pages/${p.key}/${src}.json`;
    for (const locale of content.site.locales) {
      if (locale === src) continue;
      check(`page:${p.key}`, srcFile, locale, `content/pages/${p.key}/${locale}.json`);
    }
  }
  return out;
}

/** Records the current source hash in a translation file, after a native speaker approved it. */
export function lockTranslation(root: string, sourceFile: string, translationFile: string): string {
  const hash = sourceHashOf(join(root, sourceFile));
  const abs = join(root, translationFile);
  const raw = readFileSync(abs, 'utf8');
  if (abs.endsWith('.json')) {
    const data = JSON.parse(raw);
    const { sections, ...head } = data;
    writeFileSync(abs, JSON.stringify({ ...head, sourceHash: hash, sections }, null, 2) + '\n');
  } else {
    const { data, body } = splitFrontmatter(raw);
    const fm = { ...(data as Record<string, unknown>), sourceHash: hash };
    writeFileSync(abs, `---\n${stringifyYaml(fm, { lineWidth: 0 })}---\n${body}`);
  }
  return hash;
}
