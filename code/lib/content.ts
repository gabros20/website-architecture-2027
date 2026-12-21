// Loads and validates every content file without Astro. Used by scripts/ (checks, i18n, budgets)
// and, through assemble(), by src/ so both see exactly the same model.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { z } from 'zod';
import {
  SiteSchema, WorkMetaSchema, WorkProseSchema, PageSchema, NavSchema, FooterSchema, CtasSchema,
  ServicesSchema, ClientsSchema, FactsSchema, StringsSchema, MediaManifestSchema,
  type Site, type WorkMeta, type WorkProse, type Page, type Nav, type Footer, type Ctas,
  type Services, type Clients, type Facts, type Strings, type MediaManifest,
} from '../schema/index.ts';

export type Issue = { level: 'error' | 'warning'; file: string; message: string };

export type Work = {
  id: string;
  meta: WorkMeta;
  /** Localized prose per locale present on disk. */
  prose: Record<string, WorkProse & { file: string; body: string }>;
  dir: string;
};

export type PageItem = {
  key: string;
  locales: Record<string, Page & { file: string }>;
};

export type Content = {
  root: string;
  site: Site;
  works: Work[];
  pages: PageItem[];
  nav: Nav;
  footer: Footer;
  ctas: Ctas;
  services: Services;
  clients: Clients;
  facts: Facts;
  strings: Record<string, Strings>;
  media: MediaManifest;
};

export function splitFrontmatter(source: string): { data: unknown; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!m) return { data: {}, body: source };
  return { data: parseYaml(m[1]), body: m[2] };
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function validate<S extends z.ZodType>(schema: S, value: unknown, file: string, issues: Issue[]): z.infer<S> | undefined {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  for (const e of r.error.issues) {
    issues.push({ level: 'error', file, message: `${e.path.join('.') || '(root)'}: ${e.message}` });
  }
  return undefined;
}

function dirs(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path).filter((n) => !n.startsWith('.') && statSync(join(path, n)).isDirectory()).sort();
}

/** Reads content/ from disk. Never throws on invalid content: problems come back as issues. */
export function loadContent(projectRoot = process.cwd()): { content: Content | undefined; issues: Issue[] } {
  const issues: Issue[] = [];
  const root = join(projectRoot, 'content');
  const rel = (f: string) => relative(projectRoot, f);
  const load = <S extends z.ZodType>(schema: S, file: string) => {
    if (!existsSync(file)) {
      issues.push({ level: 'error', file: rel(file), message: 'file is missing' });
      return undefined;
    }
    try {
      return validate(schema, readJson(file), rel(file), issues);
    } catch (e) {
      issues.push({ level: 'error', file: rel(file), message: `invalid JSON: ${(e as Error).message}` });
      return undefined;
    }
  };

  const site = load(SiteSchema, join(root, 'site.json'));
  if (!site) return { content: undefined, issues };

  const works: Work[] = [];
  for (const id of dirs(join(root, 'works'))) {
    const dir = join(root, 'works', id);
    const meta = load(WorkMetaSchema, join(dir, 'meta.json'));
    const prose: Work['prose'] = {};
    for (const name of readdirSync(dir).sort()) {
      const m = /^([a-z]{2})\.mdx?$/.exec(name);
      if (!m) continue;
      const file = join(dir, name);
      const { data, body } = splitFrontmatter(readFileSync(file, 'utf8'));
      const parsed = validate(WorkProseSchema, data, rel(file), issues);
      if (parsed) prose[m[1]] = { ...parsed, file: rel(file), body };
    }
    if (meta) works.push({ id, meta, prose, dir: rel(dir) });
  }

  const pages: PageItem[] = [];
  for (const key of dirs(join(root, 'pages'))) {
    const dir = join(root, 'pages', key);
    const locales: PageItem['locales'] = {};
    for (const name of readdirSync(dir).sort()) {
      const m = /^([a-z]{2})\.json$/.exec(name);
      if (!m) continue;
      const page = load(PageSchema, join(dir, name));
      if (page) locales[m[1]] = { ...page, file: rel(join(dir, name)) };
    }
    pages.push({ key, locales });
  }

  const strings: Record<string, Strings> = {};
  for (const locale of site.locales) {
    const s = load(StringsSchema, join(root, 'i18n', `${locale}.json`));
    if (s) strings[locale] = s;
  }

  const nav = load(NavSchema, join(root, 'shared', 'nav.json'));
  const footer = load(FooterSchema, join(root, 'shared', 'footer.json'));
  const ctas = load(CtasSchema, join(root, 'shared', 'ctas.json'));
  const services = load(ServicesSchema, join(root, 'shared', 'services.json'));
  const clients = load(ClientsSchema, join(root, 'shared', 'clients.json'));
  const facts = load(FactsSchema, join(root, 'shared', 'facts.json'));
  const media = load(MediaManifestSchema, join(root, 'media.json'));
  if (!nav || !footer || !ctas || !services || !clients || !facts || !media) return { content: undefined, issues };

  return {
    content: { root: projectRoot, site, works, pages, nav, footer, ctas, services, clients, facts, strings, media },
    issues,
  };
}

/** Loads content and throws with every issue listed. For build-time callers that cannot continue. */
export function loadContentOrThrow(projectRoot = process.cwd()): Content {
  const { content, issues } = loadContent(projectRoot);
  const errors = issues.filter((i) => i.level === 'error');
  if (!content || errors.length) {
    throw new Error(`Content is invalid:\n${errors.map((e) => `  ${e.file}: ${e.message}`).join('\n')}`);
  }
  return content;
}

/** Languages a work is published in: its explicit opt-out list, or every site locale. */
export function workLocales(work: Work, site: Site): string[] {
  return work.meta.locales ?? site.locales;
}

export function isPublic(work: Work, includeDrafts: boolean): boolean {
  return includeDrafts || work.meta.status === 'published';
}
