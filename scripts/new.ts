// bun run new <template> <folder> [--blank | --english]: copies a template's tracked files into a new folder and starts its git history.
// The copy records where it came from in template.json, so a later version can be compared with it.
// --blank leaves out the example: its files (`demo` in templates.json), its addresses, and what is marked `example` inside
// other files. An empty first page comes from shared/blank/.
// --english is --blank without the second language: no Hungarian files, addresses, or lines marked `hungarian`.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { named, root, templates } from './lib.ts';

const args = process.argv.slice(2);
const [id, dest] = args.filter((a) => !a.startsWith('--'));
const t = named(id);
if (!t || !dest) {
  console.error(`usage: bun run new <template> <folder> [--blank | --english]\n\n${templates.map((t) => `  ${t.id.padEnd(14)}${t.for}`).join('\n')}`);
  process.exit(1);
}
const wanted = args.includes('--blank') || args.includes('--english');
const blank = wanted && !!t.demo;
const english = args.includes('--english') && !t.alone;
if (args.includes('--english') && t.alone) console.warn(`! ${t.id} keeps its two languages: its content is written in both`);
if (wanted && !blank && !english) console.warn(`! ${t.id} has no example to leave out, so all of it comes along`);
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
}
if (blank || english) {
  if (english) for (const f of new Bun.Glob('**/*').scanSync({ cwd: target, dot: true })) {
    if (/(^|\/)hu\/|(^|[/.])hu\.|(^|\/)languages?\.spec\.ts$/.test(f)) rmSync(join(target, f));
    // The sentence for visitors without JavaScript speaks both languages.
    else if (f.endsWith('.html')) await Bun.write(join(target, f), (await Bun.file(join(target, f)).text()).replace(/ ?<span lang="hu">.*?<\/span>/g, ''));
  }
  // One line that ends with the mark, or everything between a start and an end.
  for (const f of new Bun.Glob('**/{*.{ts,tsx,astro,css,md},.env.example}').scanSync({ cwd: target, dot: true })) {
    const text = await Bun.file(join(target, f)).text();
    let rest = text;
    for (const mark of [...(blank ? ['example'] : []), ...(english ? ['hungarian'] : [])])
      rest = rest
        .replace(new RegExp(`^.*\\b${mark}:start\\b.*\\n[^]*?^.*\\b${mark}:end\\b.*\\n`, 'gm'), '')
        .replace(new RegExp(`^.*(?:// ${mark}|/\\* ${mark} \\*/|<!-- ${mark} -->)\\n`, 'gm'), '');
    // Two empty lines around what went away become one, and a list or an object whose only line went away closes on the line it opened, as the formatter writes it.
    if (rest !== text) rest = rest.replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '\n').replace(/([[{])\n\s*([\]}])/g, '$1$2');
    if (rest !== text) await Bun.write(join(target, f), rest);
  }
}
if (blank) {
  // Our picture and our words must not stand for your project when somebody shares a link.
  for (const picture of ['share.png', 'share.hu.png'].map((f) => join(target, 'public', f)))
    if (existsSync(picture)) await Bun.write(picture, Bun.file(join(root, 'shared/blank/share.png')));
}
const pkgFile = join(target, 'package.json');
if (existsSync(pkgFile)) {
  const pkg = await Bun.file(pkgFile).json();
  // The project is called after its folder, also on the hosts that read the name.
  const words = basename(target).toLowerCase().match(/[a-z0-9]+/g) ?? [t.id];
  const name = pkg.name = words.join('-').slice(0, 60);
  for (const f of ['bun.lock', 'wrangler.jsonc']) {
    const file = Bun.file(join(target, f));
    // The first name in either file is the project's own.
    if (await file.exists()) await Bun.write(file, (await file.text()).replace(/"name": "[^"]*"/, `"name": "${name}"`));
  }
  if (blank) {
    if (pkg.config?.share) pkg.config.share = { brand: words.join(' ').replace(/^./, (c) => c.toUpperCase()), headline: 'Say what it does.' };
    // A script that runs a file of the demo has nothing left to run, and no check opens a page of the demo.
    for (const [k, script] of Object.entries<string>(pkg.scripts ?? {}))
      if (t.demo!.some((d) => `${script} `.includes(` ${d}/`) || `${script} `.includes(` ${d} `))) delete pkg.scripts[k];
    if (pkg.config?.pages) pkg.config.pages = pkg.config.pages.filter((p: string) => !t.demoPages?.some((d) => p.replace(/^\/[a-z]{2}(?=\/)/, '').startsWith(d)));
    if (english && pkg.config?.pages) pkg.config.pages = pkg.config.pages.filter((p: string) => !/^\/hu(\/|$)|lang=hu/.test(p));
  }
  await Bun.write(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  // The security policy of a single-file page allows its script by hash, so it follows the new script.
  if (blank && existsSync(join(target, 'scripts/hosting.ts'))) Bun.spawnSync([process.execPath, 'scripts/hosting.ts'], { cwd: target });
}
const commit = Bun.spawnSync(['git', 'rev-parse', '--short', 'HEAD'], { cwd: root }).stdout.toString().trim();
// The template's README links back to this repo with relative paths, which a copy no longer has.
const readme = Bun.file(join(target, 'README.md'));
const home = '](https://github.com/gabros20/website-architecture-2027';
if (await readme.exists()) await Bun.write(readme, (await readme.text()).replaceAll('](../../README.md)', `${home})`).replaceAll('](../../', `${home}/blob/main/`));
await Bun.write(join(target, 'template.json'), `${JSON.stringify({ template: t.id, version: t.version, commit }, null, 2)}\n`);
Bun.spawnSync(['git', 'init', '-q', '-b', 'main'], { cwd: target });
console.log(`✔ ${t.name} ${t.version} → ${target} (${files.length} files)\n  next: cd ${target} && ${t.setup}\n  then read AGENTS.md`);
