// bun run measure: the numbers for wiki/releases.md, from the built templates. Build them first (their `ci` does).
// It measures what a person or agent has to read, what has to be installed, and what a visitor downloads.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { root, templates } from './lib.ts';

const CODE = /\.(ts|tsx|js|mjs|astro|html|css)$/;
const NOT_WRITTEN = /routeTree\.gen|tokens\.css|(^|\/)(tests?|docs|scripts|\.agents|\.claude|public|deploy|bench)\/|\.test\./;

console.log('| Template | Version | Files | Lines you own | Words for agents | Packages | Heaviest page (compressed) |');
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const t of templates) {
  const dir = join(root, 'templates', t.id);
  const files = Bun.spawnSync(['git', 'ls-files', '.'], { cwd: dir }).stdout.toString().split('\n').filter(Boolean);
  let lines = 0;
  for (const f of files.filter((f) => f === 'public/index.html' || (CODE.test(f) && !NOT_WRITTEN.test(f))))
    lines += (await Bun.file(join(dir, f)).text()).split('\n').filter((l) => l.trim()).length;
  const words = (await Bun.file(join(dir, 'AGENTS.md')).text()).split(/\s+/).length;

  // Everything the lockfile installs, direct or not.
  const bun = join(dir, 'bun.lock');
  const pnpm = join(dir, 'pnpm-lock.yaml');
  let packages = 0;
  if (existsSync(bun)) packages = [...(await Bun.file(bun).text()).split('"packages"')[1]!.matchAll(/^ {4}"/gm)].length;
  else if (existsSync(pnpm)) packages = [...(await Bun.file(pnpm).text()).split('\nsnapshots:')[0]!.split('\npackages:')[1]!.matchAll(/^ {2}\S.*:$/gm)].length;

  const report = () => Bun.spawnSync(['node', '--run', 'budget'], { cwd: dir }).stdout.toString();
  let weight = '';
  if (t.id === '0-single-html') weight = `everything ${(brotliCompressSync(await Bun.file(join(dir, 'public/index.html')).bytes()).length / 1024).toFixed(1)} KB`;
  else if (t.id === '2-astro-vanilla') weight = report().replace(/[\s\S]*\n\/en\/ +home +(\S+) +\S+ +(\S+)[\s\S]*/, 'css $2 KB, js $1 KB');
  else weight = (/Heaviest: (.*)/.exec(report())?.[1] ?? 'not built').replace(/\/\d+ KB/g, ' KB');
  console.log(`| \`${t.id}\` | ${t.version} | ${files.length} | ${lines} | ${words} | ${packages} | ${weight} |`);
}
