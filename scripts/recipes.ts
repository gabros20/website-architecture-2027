// bun scripts/recipes.ts <project> [--write]: puts every recipe of shared/fullstack/recipes/ into a full-stack project
// and makes the migration. The project's own check then says whether the recipes still work. The gate does this with a
// blank project. --write takes the files back into the recipes, after you changed or formatted them there.
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { root, run } from './lib.ts';

const project = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !(await Bun.file(join(project, 'src/server/schema.ts')).exists())) {
  console.error('usage: bun scripts/recipes.ts <a full-stack project> [--write]');
  process.exit(1);
}
const folder = join(root, 'shared/fullstack/recipes/references');
const block = /^```tsx? title="([^"]+)"\n([^]*?)^```$/gm;
const code = new Map<string, string>();

for (const name of readdirSync(folder)) {
  const file = join(folder, name);
  const text = await Bun.file(file).text();
  if (process.argv.includes('--write')) {
    let now = text;
    for (const [whole, path, old] of text.matchAll(block)) {
      const made = await Bun.file(join(project, path!)).text();
      now = now.replace(whole, () => whole.replace(old!, () => made));
    }
    if (now !== text) { await Bun.write(file, now); console.log(`✔ ${name} taken back`); }
    continue;
  }
  for (const [, path, body] of text.matchAll(block)) {
    // Two recipes may need the same small file. Then it has to be the same.
    if (code.has(path!) && code.get(path!) !== body) { console.error(`✖ ${name}: ${path} differs from the one in another recipe`); process.exit(1); }
    code.set(path!, body!);
  }
}
if (process.argv.includes('--write')) process.exit();

for (const [path, body] of code) await Bun.write(join(project, path), body);
const schema = Bun.file(join(project, 'src/server/schema.ts'));
const tables = [...code.keys()].filter((path) => path.endsWith('/tables.server.ts')).toSorted();
await Bun.write(schema, (await schema.text()) + tables.map((path) => `export * from "${path.replace('src/', '../')}";\n`).join(''));
const ok = await run('recipes in place', 'bun add aws4fetch@1.0.20 && bun run db:generate', project);
if (ok) console.log(`✔ ${code.size} files from ${readdirSync(folder).length} recipes`);
process.exit(ok ? 0 : 1);
