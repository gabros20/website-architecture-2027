// bun run new <template> <folder> [--blank | --english]: copies a template's tracked files into a new folder and starts its git history.
// The copy records where it came from in template.json, so a later version can be compared with it, and our notice in template.notice.txt.
// --blank leaves out the example: its files (`demo` in templates.json), its addresses, and what is marked `example` inside
// other files. An empty first page comes from shared/blank/.
// --english is --blank without the second language: no Hungarian files, addresses, or lines marked `hungarian`.
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { named, root, templates } from './lib.ts';

const args = process.argv.slice(2);
const [id, dest] = args.filter((a) => !a.startsWith('--'));
const t = named(id);
// A mistyped --blank would bring the whole example along without a word.
const unknown = args.filter((a) => a.startsWith('--') && !['--blank', '--english'].includes(a));
if (unknown.length) console.error(`✖ There is no ${unknown.join(' ')}\n`);
if (!t || !dest || unknown.length) {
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
const git = (...command: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(['git', ...command], { cwd: root });
  if (exitCode !== 0) { console.error(`✖ git ${command[0]}: ${stderr.toString().trim()}`); process.exit(1); }
  return stdout.toString().trim();
};
// Whatever git doesn't know about stays here: an .env, a build. So without git there is no copy.
const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard', from).split('\0').filter(Boolean);
if (!files.length) { console.error(`✖ git knows no file of ${from}`); process.exit(1); }
for (const f of files) {
  const src = join(root, f);
  if (!existsSync(src)) continue;
  if (blank && t.demo!.some((d) => f === from + d || f.startsWith(`${from}${d}/`))) continue;
  const to = join(target, f.slice(from.length));
  cpSync(src, to, { verbatimSymlinks: true });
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
  const called = basename(target).normalize('NFC');
  const words = called.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [t.id];
  const name = pkg.name = words.join('-').slice(0, 60);
  // Docker calls a project after the folder of its compose.yml, and that is "deploy" in each of them: a second one on the
  // same server would take the place of the first, and its database.
  const compose = Bun.file(join(target, 'deploy/compose.yml'));
  if (await compose.exists()) await Bun.write(compose, `# One server can hold several projects. This name keeps them and their data apart, so don't change it later.\nname: ${name}\n\n${await compose.text()}`);
  for (const f of ['bun.lock', 'wrangler.jsonc']) {
    const file = Bun.file(join(target, f));
    // The first name in either file is the project's own.
    if (await file.exists()) await Bun.write(file, (await file.text()).replace(/"name": "[^"]*"/, `"name": "${name}"`));
  }
  if (blank) {
    if (pkg.config?.share) pkg.config.share = { brand: (called.match(/[\p{L}\p{N}]+/gu) ?? words).join(' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()), headline: 'Say what it does.' };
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
// What isn't committed yet came along too, so the commit alone doesn't say what this was made of.
const commit = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', from, 'shared/blank', 'scripts/new.ts') && '-dirty');
// The template's README links back to this repo with relative paths, which a copy no longer has.
const readme = Bun.file(join(target, 'README.md'));
const home = '](https://github.com/gabros20/website-architecture-2027';
if (await readme.exists()) await Bun.write(readme, (await readme.text()).replaceAll('](../../README.md)', `${home})`).replaceAll('](../../', `${home}/blob/main/`));
await Bun.write(join(target, 'template.json'), `${JSON.stringify({ template: t.id, version: t.version, commit }, null, 2)}\n`);
// Our license asks for its notice in every copy. It isn't called LICENSE: that would speak for the whole project.
await Bun.write(join(target, 'template.notice.txt'), `This project started from ${t.id}, one of the web templates at https://github.com/gabros20/website-architecture-2027.
The notice below is for the parts that came from there, and has to stay with them. What you add is yours, under any terms you like.

${await Bun.file(join(root, 'LICENSE')).text()}`);
Bun.spawnSync(['git', 'init', '-q', '-b', 'main'], { cwd: target });
console.log(`✔ ${t.name} ${t.version} → ${target} (${files.length} files)\n  next: cd ${target} && ${t.setup}\n  then read AGENTS.md`);
if (commit.endsWith('-dirty')) console.warn('! this collection has changes that nobody has committed, and the copy has them too');
if (t.setup.startsWith('bun')) console.log('  it needs Bun 1.5 (bun --version). An older one can\'t read bun.lock: bun upgrade');
