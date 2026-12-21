// pnpm work:new <id>: creates content/works/<id>/ with meta.json and a file per language, ready to fill.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadContentOrThrow } from '../lib/content.ts';

const id = process.argv[2];
if (!id || !/^[a-z0-9-]+$/.test(id)) { console.error('usage: pnpm work:new <id> [--rung=1..6]   (lowercase letters, digits, hyphens)'); process.exit(1); }
const content = loadContentOrThrow();
const dir = join('content/works', id);
if (existsSync(dir)) { console.error(`✖ ${dir} already exists`); process.exit(1); }
const rung = process.argv.find((a) => a.startsWith('--rung='))?.slice(7);
if (rung !== undefined && !/^[1-6]$/.test(rung)) { console.error('usage: --rung=1..6'); process.exit(1); }
mkdirSync(dir, { recursive: true });
const order = Math.max(0, ...content.works.map((w) => w.meta.order)) + 1;
const common = { theme: 'paper', featured: false, order, status: 'draft', sourceLocale: content.site.sourceLocale };
const todo = (text: string) => Object.fromEntries(content.site.locales.map((l) => [l, text]));
// A rung page has no client, services, year or photograph: it draws its own cover and lists three facts in the header.
const meta = rung
  ? { ...common, rung: Number(rung), facts: [{ label: todo('TODO'), value: todo('TODO') }] }
  : { year: new Date().getFullYear(), client: 'todo', services: ['todo'], cover: 'todo', ...common };
writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
for (const locale of content.site.locales) {
  const source = locale === content.site.sourceLocale;
  writeFileSync(join(dir, `${locale}.mdx`), `---
slug: ${id}
title: "TODO title (${locale})"
summary: "TODO one or two sentences (20–220 characters) for cards and search results."
seo:
  description: "TODO 50–170 characters for search results, in ${content.site.localeNames[locale]}."
${source ? '' : 'sourceHash: PENDING\n'}---

TODO body. Components allowed in case studies are listed in AGENTS.md (Gallery, MediaPair, Video, Quote, Scene).
`);
}
console.log(`created ${dir} (status: draft). Next: pnpm media:push <file> --id <media-id>, fill the TODOs, then pnpm check.`);
