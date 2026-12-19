// pnpm guard [--dist]
// Source rules that are not lint rules:
//   - no client UI framework (packages or client:* directives) outside pages approved in a decision record
//   - .astro files only in src/
//   - no media in git outside tests/fixtures/ (media types, or any file over 500 KB)
// With --dist, also scans the build output:
//   - no source maps, no drafts (by slug and title), no editor or preview code
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { loadContentOrThrow } from '../lib/content.ts';
import { printIssues } from './lib/report.ts';
import type { Issue } from '../lib/content.ts';

const root = process.cwd();
const issues: Issue[] = [];
const err = (file: string, message: string) => issues.push({ level: 'error', file, message });
const SKIP = new Set(['node_modules', 'dist', '.astro', '.git', '.fixtures-tmp', 'test-results', 'playwright-report', '.lighthouseci']);

function* walk(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) yield* walk(abs);
    else yield abs;
  }
}

// Islands approved by decision record: docs/decisions/*.md lines like "island-page: /hu/valami/"
const approved = new Set<string>();
for (const f of walk(join(root, 'docs/decisions'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/^island-page:\s*(\S+)/gm)) approved.add(m[1]);
}

const FRAMEWORKS = /^(react|react-dom|preact|vue|svelte|solid-js|lit|@astrojs\/(react|preact|vue|svelte|solid-js|alpinejs)|alpinejs)$/;
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
  if (FRAMEWORKS.test(dep) && approved.size === 0) err('package.json', `client UI framework "${dep}" needs a decision record (spec: complexity ladder)`);
}

const MEDIA = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.mp4', '.webm', '.mov', '.glb', '.gltf', '.riv', '.splinecode', '.psd', '.tif', '.tiff']);
for (const abs of walk(root)) {
  const rel = relative(root, abs);
  const ext = extname(abs).toLowerCase();
  if (ext === '.astro' && !rel.startsWith('src/')) err(rel, '.astro files belong in src/ only (Astro boundary)');
  if (ext === '.astro' && /\sclient:[a-z]+/.test(readFileSync(abs, 'utf8')) && approved.size === 0) {
    err(rel, 'client:* directive (framework island) without a decision record');
  }
  // Allowed: test fixtures, screenshot baselines (tests/**/*-snapshots/), and the small static files in public/
  if (!rel.startsWith('tests/fixtures/') && !/^tests\/.*-snapshots\//.test(rel) && !rel.startsWith('public/')) {
    if (MEDIA.has(ext)) err(rel, 'media file in git: use pnpm media:push (originals live in object storage)');
    else if (statSync(abs).size > 500 * 1024) err(rel, 'file over 500 KB in git');
  }
}

if (process.argv.includes('--dist')) {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) err('dist', 'no build output: run pnpm build first');
  const content = loadContentOrThrow(root);
  const drafts = content.works.filter((w) => w.meta.status === 'draft');
  const needles = drafts.flatMap((w) => Object.values(w.prose).flatMap((p) => [`/${p.slug}/`, `/${p.slug}.md`, p.title]));
  for (const abs of walk(dist)) {
    const rel = relative(root, abs);
    if (abs.endsWith('.map')) err(rel, 'source map in public output');
    if (!/\.(html|xml|txt|md|js)$/.test(abs)) continue;
    const text = readFileSync(abs, 'utf8');
    for (const n of needles) if (text.includes(n)) err(rel, `draft content in public output: "${n}"`);
    if (/\/admin\/|pages-cms|decap-cms/i.test(text) && abs.endsWith('.html')) err(rel, 'editor code in public output');
  }
}

const { errors } = printIssues('guard', issues);
process.exit(errors ? 1 : 0);
