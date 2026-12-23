// bun run new <template> <folder> [--blank]: copies a template's tracked files into a new folder and starts its git history.
// The copy records where it came from in template.json, so a later version can be compared with it.
// --blank leaves out the example: its files (`demo` in templates.json), its addresses, and what is marked `example` inside
// other files. An empty first page comes from shared/blank/.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { named, root, templates } from './lib.ts';

const args = process.argv.slice(2);
const [id, dest] = args.filter((a) => !a.startsWith('--'));
const t = named(id);
if (!t || !dest) {
  console.error(`usage: bun run new <template> <folder> [--blank]\n\n${templates.map((t) => `  ${t.id.padEnd(14)}${t.for}`).join('\n')}`);
  process.exit(1);
}
const blank = args.includes('--blank') && !!t.demo;
if (args.includes('--blank') && !blank) console.warn(`! ${t.id} has no blank version yet: its sample content comes along`);
const target = resolve(process.env.INIT_CWD ?? process.cwd(), dest);
if (existsSync(target) && readdirSync(target).length) { console.error(`✖ ${target} is not empty`); process.exit(1); }

const from = `templates/${t.id}/`;
const files = Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard', from], { cwd: root }).stdout.toString().split('\n').filter(Boolean);
for (const f of files) {
  const src = join(root, f);
  if (!existsSync(src)) continue;
  if (blank && t.demo!.some((d) => f === from + d || f.startsWith(`${from}${d}/`))) continue;
  const to = join(target, f.slice(from.length));
  mkdirSync(dirname(to), { recursive: true });
  Bun.spawnSync(['cp', '-P', src, to]);
}
if (blank) {
  // Both full-stack templates start with the same words and the same first migration.
  const layers = [...(t.shared?.includes('fullstack') ? ['fullstack'] : []), t.id].map((l) => join(root, 'shared/blank', l));
  for (const over of layers) for (const f of new Bun.Glob('**/*').scanSync({ cwd: over, dot: true })) {
    const to = join(target, f);
    if (/\.(png|jpe?g|webp|avif|woff2|glb)$/.test(f)) { await Bun.write(to, Bun.file(join(over, f))); continue; }
    let text = await Bun.file(join(over, f)).text();
    // A single-file page keeps its own head with the tokens. Only what follows this marker is replaced.
    const marker = '/* This page */';
    if (text.startsWith(marker)) {
      const head = (await Bun.file(to).text()).split(marker)[0]!;
      text = head.replace(/(<title>|:title" content=")[^<"]*/g, '$1Your page').replace(/(description" content=")[^"]*/g, '$1One sentence that says what this page is for and who it is for. Search engines show it.') + text;
    }
    await Bun.write(to, text);
  }
  // One line that ends with the mark, or everything between a start and an end.
  for (const f of new Bun.Glob('**/*.{ts,tsx,css,md}').scanSync({ cwd: target, dot: true })) {
    const text = await Bun.file(join(target, f)).text();
    const rest = text
      .replace(/^.*\bexample:start\b.*\n[^]*?^.*\bexample:end\b.*\n/gm, '')
      .replace(/^.*(?:\/\/ example|\/\* example \*\/|<!-- example -->)\n/gm, '');
    if (rest !== text) await Bun.write(join(target, f), rest);
  }
  // A script that runs a file of the demo has nothing left to run, and no check opens a page of the demo.
  const pkgFile = join(target, 'package.json');
  if (existsSync(pkgFile)) {
    const pkg = await Bun.file(pkgFile).json();
    const gone = Object.keys(pkg.scripts ?? {}).filter((k) => t.demo!.some((d) => `${pkg.scripts[k]} `.includes(` ${d}/`) || `${pkg.scripts[k]} `.includes(` ${d} `)));
    for (const k of gone) delete pkg.scripts[k];
    const pages = (pkg.config?.pages ?? []) as string[];
    const left = pages.filter((p) => !t.demoPages?.some((d) => p.replace(/^\/[a-z]{2}(?=\/)/, '').startsWith(d)));
    if (pages.length) pkg.config.pages = left;
    if (gone.length || left.length < pages.length) await Bun.write(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  }
  // The security policy of a single-file page allows its script by hash, so it follows the new script.
  if (existsSync(join(target, 'scripts/hosting.ts'))) Bun.spawnSync([process.execPath, 'scripts/hosting.ts'], { cwd: target });
}
const commit = Bun.spawnSync(['git', 'rev-parse', '--short', 'HEAD'], { cwd: root }).stdout.toString().trim();
// The template's README links back to this repo with a relative path, which a copy no longer has.
const readme = Bun.file(join(target, 'README.md'));
if (await readme.exists()) await Bun.write(readme, (await readme.text()).replaceAll('](../../README.md)', '](https://github.com/gabros20/website-architecture-2027)'));
await Bun.write(join(target, 'template.json'), `${JSON.stringify({ template: t.id, version: t.version, commit }, null, 2)}\n`);
Bun.spawnSync(['git', 'init', '-q', '-b', 'main'], { cwd: target });
console.log(`✔ ${t.name} ${t.version} → ${target} (${files.length} files)\n  next: cd ${target} && ${t.setup}\n  then read AGENTS.md`);
