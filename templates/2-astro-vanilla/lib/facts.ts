// Build facts: every number the site prints lives in content/shared/facts.json and sections point at it by id.
// This module resolves a fact for display (used by src/ and lib/markdown.ts) and holds the checks that
// scripts/check-facts.ts runs: static ones in `pnpm check`, measured ones (against the build) in `pnpm test:site`.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Content, Issue } from './content.ts';
import type { Fact } from '../schema/shared.ts';
import { SECTION_TYPES } from '../schema/page.ts';
import { buildRoutes } from './routes.ts';

export type FactView = {
  id: string;
  /** The number, for bars and comparisons (a counted fact is counted here). */
  value: number;
  /** The printed number: `text` when the fact has one, else `value` formatted for the language. */
  text: string;
  /** Printed after the number; empty for counts and scores. */
  unit: string;
  label: string;
  source: string;
  asOf: string;
  check?: string;
};

const NO_UNIT = new Set(['count', 'score']);
const UNIT_HU: Record<string, string> = { bytes: 'bájt' };

export function unitLabel(unit: string, locale: string): string {
  if (NO_UNIT.has(unit)) return '';
  return locale === 'hu' ? (UNIT_HU[unit] ?? unit) : unit;
}

/** Decimal comma in Hungarian, grouping by language; keeps the digits the fact stores. */
export function formatNumber(n: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(n);
}

export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
}

/** Counts a fact with a count: check takes from the project itself. */
export function countOf(kind: string, content: Content): number {
  const root = content.root;
  switch (kind) {
    case 'fixtures': return (readFileSync(join(root, 'tests/fixtures/cases.ts'), 'utf8').match(/^ {4}name: '/gm) ?? []).length;
    case 'routes': return buildRoutes(content, { includeDrafts: false }).entries.length;
    case 'sectionTypes': return SECTION_TYPES.length;
    case 'scenes': return (readFileSync(join(root, 'scenes/registry.js'), 'utf8').match(/^ {2}'[a-z0-9-]+':/gm) ?? []).length;
    default: throw new Error(`unknown count "${kind}"`);
  }
}

export function factNumber(fact: Fact, content: Content): number {
  if (fact.value !== undefined) return fact.value;
  return countOf(fact.check!.slice('count:'.length), content);
}

export function findFact(content: Content, id: string): Fact | undefined {
  return content.facts.items.find((f) => f.id === id);
}

/** Resolves a fact for display. An unknown id or a missing label is a build error, never a blank. */
export function resolveFact(content: Content, id: string, locale: string): FactView {
  const fact = findFact(content, id);
  if (!fact) throw new Error(`Unknown fact "${id}" (content/shared/facts.json)`);
  const label = fact.label[locale];
  if (label === undefined) throw new Error(`Fact "${id}" has no ${locale} label`);
  const value = factNumber(fact, content);
  // A `text` override is written once, with a decimal point; Hungarian reads a comma.
  const written = locale === 'hu' ? fact.text?.replace(/(\d)\.(\d)/g, '$1,$2') : fact.text;
  return {
    id, value, text: written ?? formatNumber(value, locale), unit: unitLabel(fact.unit, locale),
    label, source: fact.source, asOf: fact.asOf, check: fact.check,
  };
}

export type BudgetRefName = 'home.js' | 'content.js' | 'contact.js' | 'case-study.js' | 'css' | 'sharedCss' | 'lcpImage';

/** A budget in KB, read from budgets.json so a budget is never typed into content. `css` and `lcpImage` are the home template's. */
export function budgetValue(root: string, ref: BudgetRefName): number {
  const budgets = JSON.parse(readFileSync(join(root, 'budgets.json'), 'utf8'));
  if (ref === 'sharedCss') return budgets.cssOnEveryPage;
  if (ref === 'css' || ref === 'lcpImage') return budgets.templates.home[ref];
  const [template, key] = ref.split('.');
  return budgets.templates[template][key];
}

/** Sources the demo content quotes from the template collection. A project copied out of it doesn't have them. */
const COLLECTION = ['docs/architecture-final.md', 'docs/benchmarks/', 'bench/'];

/** Whether a source path exists. In a copied project (template.json) the template's own prefix is dropped, and the
 * demo's sources in the collection count as given; everything else must be a real file. */
function sourceExists(repo: string, projectRoot: string, path: string): boolean {
  if (existsSync(join(repo, path))) return true;
  if (!existsSync(join(projectRoot, 'template.json'))) return false;
  return existsSync(join(projectRoot, path.replace(/^templates\/[^/]+\//, ''))) || COLLECTION.some((c) => path.startsWith(c));
}

/** A source path as the page prints it: relative to the template, not to the collection it lives in. */
export const shownPath = (path: string): string => path.split('#')[0]!.replace(/templates\/2-astro-vanilla\/(?=\S)/g, '');

/** The repository root: the nearest folder upward with a .git entry (templates/2-astro-vanilla/ may be a subfolder of it). */
export function repoRoot(projectRoot: string): string {
  let dir = resolve(projectRoot);
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir;
    const up = dirname(dir);
    if (up === dir) return resolve(projectRoot);
    dir = up;
  }
}

export const sourceFile = (source: string) => source.split('#')[0];

/** Every fact id a section names, with the file and section: `fact` (figures), `facts` (compare), and a weigh
 * section's `speed`, chart `facts` and `others`. */
export function factUses(content: Content): Array<{ id: string; file: string; section: string }> {
  const uses: Array<{ id: string; file: string; section: string }> = [];
  for (const page of content.pages) {
    for (const p of Object.values(page.locales)) {
      for (const s of p.sections) {
        const rec = s as Record<string, unknown>;
        const charts = (rec.charts as Array<Record<string, unknown>> | undefined) ?? [];
        if (typeof rec.speed === 'string') uses.push({ id: rec.speed, file: p.file, section: s.id });
        const nested = [...((rec.items as unknown[]) ?? []), ...((rec.rows as unknown[]) ?? []), ...charts,
          ...charts.flatMap((c) => (c.others as unknown[]) ?? [])] as Array<Record<string, unknown>>;
        for (const o of nested) {
          if (typeof o.fact === 'string') uses.push({ id: o.fact, file: p.file, section: s.id });
          if (Array.isArray(o.facts)) for (const id of o.facts) uses.push({ id: String(id), file: p.file, section: s.id });
        }
      }
    }
  }
  return uses;
}

/** Repository paths a ledger row names in `ref` (a list separated by commas or semicolons). */
export function refPaths(ref: string): string[] {
  return ref.split(/[,;]/).map((x) => x.trim().replace(/^`|`$/g, '')).filter(Boolean);
}

function benchValue(bench: unknown, path: string): number | undefined {
  let cur: unknown = bench;
  for (const key of path.split(/[.[\]]+/).filter(Boolean)) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  if (typeof cur === 'number') return cur;
  if (typeof cur === 'string') {
    const n = Number.parseFloat(cur.replace(/,/g, ''));
    return Number.isNaN(n) ? undefined : n;
  }
  return undefined;
}

type Report = {
  rows: Array<{ template: string; js: number; jsLater: number; css: number; lcpImage: number | null }>;
  sharedCss: number;
  scenes: Record<string, number>;
};

/** Static checks, no build needed (pnpm check). */
export function checkFacts(content: Content, opts: { repo?: string } = {}): Issue[] {
  const issues: Issue[] = [];
  const file = 'content/shared/facts.json';
  const err = (f: string, message: string) => issues.push({ level: 'error', file: f, message });
  const repo = opts.repo ?? repoRoot(content.root);
  const ids = new Set<string>();
  const benchFile = join(content.root, 'src/lab/benchmarks/3d-scroll.json');
  const bench = existsSync(benchFile) ? JSON.parse(readFileSync(benchFile, 'utf8')) : undefined;
  const budgets = JSON.parse(readFileSync(join(content.root, 'budgets.json'), 'utf8'));

  for (const fact of content.facts.items) {
    if (ids.has(fact.id)) err(file, `duplicate fact id "${fact.id}"`);
    ids.add(fact.id);
    if (!sourceExists(repo, content.root, sourceFile(fact.source))) err(file, `fact "${fact.id}": source "${fact.source}" does not exist in the repository`);
    for (const l of content.site.locales) if (!fact.label[l]?.trim()) err(file, `fact "${fact.id}": missing ${l} label`);
    const [kind, rest = ''] = (fact.check ?? '').split(/:(.*)/s);
    if (kind === 'budget') {
      const scene = /^scene\.(.+)$/.exec(rest);
      if (scene && !budgets.scenes?.[scene[1]]) err(file, `fact "${fact.id}": check ${fact.check} names a scene without a cap in budgets.json`);
      if (!scene && rest !== 'sharedCss' && budgets.templates[rest.split('.')[0]] === undefined) err(file, `fact "${fact.id}": check ${fact.check} names a template that is not in budgets.json`);
    } else if (kind === 'bench') {
      if (!bench || benchValue(bench, rest) === undefined) err(file, `fact "${fact.id}": check ${fact.check} does not resolve to a number in src/lab/benchmarks/3d-scroll.json`);
    }
  }

  const uses = factUses(content);
  for (const u of uses) if (!ids.has(u.id)) err(u.file, `section "${u.section}": unknown fact "${u.id}" (content/shared/facts.json)`);
  const used = new Set(uses.map((u) => u.id));
  const unused = content.facts.items.filter((f) => !used.has(f.id)).map((f) => f.id);
  if (unused.length) issues.push({ level: 'warning', file, message: `${unused.length} fact(s) are not used by any section yet (first: ${unused.slice(0, 4).join(', ')})` });

  for (const page of content.pages) {
    for (const p of Object.values(page.locales)) {
      for (const s of p.sections) {
        if (s.type === 'ledger') {
          for (const row of s.rows) for (const path of row.ref ? refPaths(row.ref) : []) {
            if (!sourceExists(repo, content.root, path)) err(p.file, `section "${s.id}": ledger ref "${path}" does not exist in the repository`);
          }
        }
        if (s.type === 'compare') {
          s.rows.forEach((row, n) => {
            const units = new Set(row.facts.map((id) => findFact(content, id)?.unit).filter(Boolean));
            if (units.size > 1) err(p.file, `section "${s.id}": row ${n + 1} mixes units (${[...units].join(', ')}); bars share one scale per row`);
          });
        }
      }
    }
  }
  return issues;
}

/** The value the build measures for a fact's `check`; undefined when the report does not cover it. */
export function measuredValue(check: string, ctx: { content: Content; report: Report; bench: unknown }): number | undefined {
  const [kind, rest = ''] = check.split(/:(.*)/s);
  const kib = (bytes: number) => bytes / 1024;
  if (kind === 'count') return countOf(rest, ctx.content);
  if (kind === 'bench') return benchValue(ctx.bench, rest);
  if (kind === 'budget') {
    if (rest === 'sharedCss') return kib(ctx.report.sharedCss);
    const scene = /^scene\.(.+)$/.exec(rest);
    if (scene) return ctx.report.scenes[scene[1]] === undefined ? undefined : kib(ctx.report.scenes[scene[1]]);
    const [template, key] = rest.split('.') as [string, 'js' | 'jsLater' | 'css' | 'lcpImage'];
    const values = ctx.report.rows.filter((r) => r.template === template).map((r) => r[key]).filter((v): v is number => v !== null);
    return values.length ? kib(Math.max(...values)) : undefined;
  }
  return undefined;
}

/** Measured checks (pnpm test:site): a stored number that differs from what the build measures is stale. */
export function checkFactsMeasured(content: Content, report: Report, bench: unknown): Issue[] {
  const issues: Issue[] = [];
  const file = 'content/shared/facts.json';
  for (const fact of content.facts.items) {
    if (!fact.check || fact.value === undefined) continue;
    const measured = measuredValue(fact.check, { content, report, bench });
    if (measured === undefined) {
      issues.push({ level: 'error', file, message: `fact "${fact.id}": the build report has nothing for ${fact.check}` });
      continue;
    }
    const tolerance = fact.check.startsWith('budget:') ? 0.05 : 1e-9;
    if (Math.abs(measured - fact.value) > tolerance) {
      const shown = fact.check.startsWith('budget:') ? Math.round(measured * 10) / 10 : measured;
      issues.push({ level: 'error', file, message: `fact "${fact.id}" is stale: stored ${fact.value}, the build measures ${shown} (${fact.check}); update the value and asOf, or fix what changed` });
    }
  }
  return issues;
}
