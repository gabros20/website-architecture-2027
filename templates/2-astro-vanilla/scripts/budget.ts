// pnpm budget: per-template weight of the built pages in dist/, against budgets.json.
// Reads each page's HTML, follows static imports of its module scripts (dynamic import() is "later"),
// and measures brotli size (quality 11). Writes .astro/budget-report.json for the pull-request comment.
import { readFileSync, existsSync, statSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, posix } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { loadContentOrThrow } from '../lib/content.ts';
import { buildRoutes } from '../lib/routes.ts';

const root = process.cwd();
const dist = join(root, 'dist');
const budgets = JSON.parse(readFileSync(join(root, 'budgets.json'), 'utf8'));
const classesFile = join(root, '.astro/asset-classes.json');
const classes: Record<string, string> = existsSync(classesFile) ? JSON.parse(readFileSync(classesFile, 'utf8')) : {};

const kib = (n: number) => Math.round((n / 1024) * 10) / 10;
const brCache = new Map<string, number>();
const br = (key: string, data: Buffer | string) => {
  if (!brCache.has(key)) brCache.set(key, brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length);
  return brCache.get(key)!;
};

const STATIC = /(?:^|[;\s}])(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?["'`]([^"'`]+\.js)["'`]/g;
const DYNAMIC = /import\(\s*["'`]([^"'`]+\.js)["'`]\s*\)/g;
const urlToFile = (url: string) => join(dist, url.replace(/^\//, ''));

function closure(entries: string[]): { statics: Set<string>; later: Set<string> } {
  const statics = new Set<string>();
  const later = new Set<string>();
  const visit = (url: string, into: Set<string>) => {
    if (into.has(url) || (into === later && statics.has(url))) return;
    into.add(url);
    const file = urlToFile(url);
    if (!existsSync(file)) return;
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(STATIC)) visit(posix.join(posix.dirname(url), m[1]), into);
    for (const m of code.matchAll(DYNAMIC)) visit(posix.join(posix.dirname(url), m[1]), later);
  };
  for (const e of entries) visit(e, statics);
  for (const s of statics) later.delete(s);
  return { statics, later };
}

const fileBr = (url: string) => (existsSync(urlToFile(url)) ? br(url, readFileSync(urlToFile(url))) : 0);

function* htmlFiles(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    const abs = join(dir, n);
    if (statSync(abs).isDirectory()) yield* htmlFiles(abs);
    else if (n.endsWith('.html')) yield abs;
  }
}

if (!existsSync(dist)) {
  console.error('✖ no dist/: run pnpm build first');
  process.exit(1);
}
const content = loadContentOrThrow(root);
const routes = buildRoutes(content, { includeDrafts: process.env.PUBLIC_PREVIEW === '1' });
const templateOf = (path: string) => (/\/404(\.html)?$/.test(path) ? '404' : routes.entries.find((e) => e.path === path)?.template);

type Row = { page: string; template: string; js: number; jsLater: number; css: number; fonts: number; lcpImage: number | null; heavy: string[] };
const rows: Row[] = [];
const cssPerPage: Array<Set<string>> = [];
const cssSize = new Map<string, number>();
const errors: string[] = [];

for (const abs of htmlFiles(dist)) {
  const rel = '/' + relative(dist, abs).replaceAll('\\', '/');
  const path = rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel;
  const template = templateOf(path);
  if (!template) continue;
  const html = readFileSync(abs, 'utf8');

  const entries = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?:speculationrules|application\/ld\+json)")[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const { statics, later } = closure(entries);
  const heavy = [...statics].filter((u) => classes[u.replace(/^\//, '')]);
  const js = [...statics].reduce((n, u) => n + fileBr(u), 0) + inline.reduce((n, s, i) => n + br(`${rel}#inline${i}`, s), 0);
  const jsLater = [...later].reduce((n, u) => n + fileBr(u), 0);

  const css = new Set<string>();
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) { css.add(m[1]); cssSize.set(m[1], fileBr(m[1])); }
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) { const k = `inline:${m[1]}`; css.add(k); cssSize.set(k, br(k, m[1])); }
  cssPerPage.push(css);

  const fonts = [...html.matchAll(/<link[^>]*rel="preload"[^>]*as="font"[^>]*href="([^"]+)"|<link[^>]*href="([^"]+)"[^>]*as="font"/g)]
    .map((m) => m[1] ?? m[2]).reduce((n, u) => n + (existsSync(urlToFile(u)) ? statSync(urlToFile(u)).size : 0), 0);

  // First-screen image: the <img fetchpriority="high">; its largest AVIF candidate
  let lcpImage: number | null = null;
  const pic = /<picture[^>]*>((?:(?!<\/picture>)[\s\S])*?<img[^>]*fetchpriority="high"[^>]*>)/.exec(html);
  if (pic) {
    const img = /<img[^>]*>/.exec(pic[1])![0];
    if (!/\swidth="\d+"/.test(img) || !/\sheight="\d+"/.test(img)) errors.push(`${rel}: first-screen image without width and height`);
    const avif = /<source[^>]*srcset="([^"]+)"[^>]*type="image\/avif"|<source[^>]*type="image\/avif"[^>]*srcset="([^"]+)"/.exec(pic[1]);
    const candidates = (avif?.[1] ?? avif?.[2] ?? '').split(',').map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
    if (!candidates.length) errors.push(`${rel}: first-screen image has no AVIF source`);
    lcpImage = Math.max(0, ...candidates.map((u) => (existsSync(urlToFile(u)) ? statSync(urlToFile(u)).size : 0)));
  }

  const cssTotal = [...css].reduce((n, k) => n + (cssSize.get(k) ?? 0), 0);
  rows.push({ page: path, template, js, jsLater, css: cssTotal, fonts, lcpImage, heavy });
  const b = budgets.templates[template];
  if (!b) { errors.push(`${path}: no budget for template "${template}"`); continue; }
  if (kib(js) > b.js) errors.push(`${path} (${template}): JavaScript ${kib(js)} KB > ${b.js} KB`);
  if (kib(cssTotal) > b.css) errors.push(`${path} (${template}): CSS ${kib(cssTotal)} KB > ${b.css} KB`);
  if (lcpImage !== null && kib(lcpImage) > b.lcpImage) errors.push(`${path} (${template}): first-screen image ${kib(lcpImage)} KB > ${b.lcpImage} KB`);
  if (heavy.length) errors.push(`${path}: scene or engine code loads before interaction: ${heavy.join(', ')}`);
}

for (const e of routes.entries) if (!rows.some((r) => r.page === e.path)) errors.push(`${e.path}: no built page to weigh`);

const shared = cssPerPage.reduce((a, s) => new Set([...a].filter((x) => s.has(x))));
const sharedCss = [...shared].reduce((n, k) => n + (cssSize.get(k) ?? 0), 0);
if (kib(sharedCss) > budgets.cssOnEveryPage) errors.push(`CSS loaded on every page: ${kib(sharedCss)} KB > ${budgets.cssOnEveryPage} KB`);

// Scene weight after activation: the scene chunk and everything it pulls in
const scenes: Record<string, number> = {};
for (const [file, cls] of Object.entries(classes)) {
  const m = /^scene:([a-z0-9-]+)/.exec(cls);
  if (!m) continue;
  const { statics } = closure([`/${file}`]);
  scenes[m[1]] = [...statics].reduce((n, u) => n + fileBr(u), 0);
  const cap = budgets.scenes?.[m[1]]?.activated;
  if (cap === undefined) errors.push(`scene ${m[1]}: no activated-weight cap in budgets.json`);
  else if (kib(scenes[m[1]]) > cap) errors.push(`scene ${m[1]}: ${kib(scenes[m[1]])} KB after activation > ${cap} KB`);
}

const pad = (s: string | number, n: number) => String(s).padEnd(n);
console.log(`${pad('page', 34)}${pad('template', 12)}${pad('JS', 8)}${pad('later', 8)}${pad('CSS', 8)}${pad('fonts*', 8)}first image`);
for (const r of rows.sort((a, b) => a.page.localeCompare(b.page))) {
  console.log(`${pad(r.page, 34)}${pad(r.template, 12)}${pad(kib(r.js), 8)}${pad(kib(r.jsLater), 8)}${pad(kib(r.css), 8)}${pad(kib(r.fonts), 8)}${r.lcpImage === null ? '–' : kib(r.lcpImage)}`);
}
console.log(`CSS on every page: ${kib(sharedCss)} KB · scenes after activation: ${Object.entries(scenes).map(([k, v]) => `${k} ${kib(v)} KB`).join(', ') || 'none'}`);
console.log('KB = KiB brotli q11; fonts* and images are raw bytes (already compressed); "later" = reachable by dynamic import');

mkdirSync(join(root, '.astro'), { recursive: true });
writeFileSync(join(root, '.astro/budget-report.json'), JSON.stringify({ rows, sharedCss, scenes, errors }, null, 2) + '\n');
for (const e of errors) console.log(`✖ ${e}`);
console.log(errors.length ? `✖ budget: ${errors.length} failure(s)` : '✔ budget: all templates within budget');
process.exit(errors.length ? 1 : 0);
