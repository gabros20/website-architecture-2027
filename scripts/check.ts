// bun run check: the repo itself, in under a second. Manifest and folders agree, and no Markdown link is dead.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { root, templates } from './lib.ts';

const errors: string[] = [];

const dirs = readdirSync(join(root, 'templates'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
for (const d of dirs) if (!templates.some((t) => t.id === d)) errors.push(`templates/${d} is not in templates.json`);
for (const t of templates) {
  if (!dirs.includes(t.id)) errors.push(`templates.json names ${t.id}, but the folder is missing`);
  for (const f of ['AGENTS.md', 'README.md', 'DESIGN.md']) if (!existsSync(join(root, 'templates', t.id, f))) errors.push(`templates/${t.id} has no ${f}`);
}

const docs = ['README.md', 'AGENTS.md', ...new Bun.Glob('{wiki,skills}/**/*.md').scanSync(root), ...templates.flatMap((t) => ['README.md', 'AGENTS.md'].map((f) => `templates/${t.id}/${f}`))];
for (const doc of docs) {
  if (!existsSync(join(root, doc))) continue;
  const text = (await Bun.file(join(root, doc)).text()).replace(/```[\s\S]*?```/g, '');
  for (const [, link] of text.matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g))
    if (!existsSync(join(root, dirname(doc), decodeURI(link!)))) errors.push(`${doc}: dead link ${link}`);
}

if (Bun.spawnSync([process.execPath, 'scripts/sync.ts', '--check'], { cwd: root, stderr: 'inherit' }).exitCode) errors.push('shared files drifted');

for (const e of errors) console.error(`✖ ${e}`);
if (errors.length) process.exit(1);
console.log(`✔ repo: ${templates.length} templates, ${docs.length} documents`);
