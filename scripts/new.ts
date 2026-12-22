// bun run new <template> <folder>: copies a template's tracked files into a new folder and starts its git history.
// The copy records where it came from in template.json, so a later version can be compared with it.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { root, templates } from './lib.ts';

const [id, dest] = process.argv.slice(2);
const t = templates.find((t) => t.id === id || t.id.replace(/^\d-/, '') === id);
if (!t || !dest) {
  console.error(`usage: bun run new <template> <folder>\n\n${templates.map((t) => `  ${t.id.padEnd(14)}${t.for}`).join('\n')}`);
  process.exit(1);
}
const target = resolve(process.env.INIT_CWD ?? process.cwd(), dest);
if (existsSync(target) && readdirSync(target).length) { console.error(`✖ ${target} is not empty`); process.exit(1); }

const from = `templates/${t.id}/`;
const files = Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard', from], { cwd: root }).stdout.toString().split('\n').filter(Boolean);
for (const f of files) {
  const src = join(root, f);
  if (!existsSync(src)) continue;
  const to = join(target, f.slice(from.length));
  mkdirSync(dirname(to), { recursive: true });
  Bun.spawnSync(['cp', '-P', src, to]);
}
const commit = Bun.spawnSync(['git', 'rev-parse', '--short', 'HEAD'], { cwd: root }).stdout.toString().trim();
// The template's README links back to this repo with a relative path, which a copy no longer has.
const readme = Bun.file(join(target, 'README.md'));
if (await readme.exists()) await Bun.write(readme, (await readme.text()).replaceAll('](../../README.md)', '](https://github.com/gabros20/website-architecture-2027)'));
await Bun.write(join(target, 'template.json'), `${JSON.stringify({ template: t.id, version: t.version, commit }, null, 2)}\n`);
Bun.spawnSync(['git', 'init', '-q', '-b', 'main'], { cwd: target });
console.log(`✔ ${t.name} ${t.version} → ${target} (${files.length} files)\n  next: cd ${target} && ${t.setup}\n  then read AGENTS.md`);
