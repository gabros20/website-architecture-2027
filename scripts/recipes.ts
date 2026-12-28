// bun scripts/recipes.ts <project> [--write]: puts every recipe into a full-stack project with the project's own
// `bun run add`. Its tests then say whether the recipes still work; the gate does this with a blank project.
// --write takes the files back into shared/fullstack/recipes/, after you changed or formatted them there.
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { belongs, blocks } from '../shared/fullstack/scripts/add.ts';
import { root, run } from './lib.ts';

const project = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !existsSync(join(project, 'src/server/schema.ts'))) {
  console.error('usage: bun scripts/recipes.ts <a full-stack project> [--write]');
  process.exit(1);
}
if (!process.argv.includes('--write')) process.exit((await run('recipes in place', 'bun scripts/add.ts --all', project)) ? 0 : 1);

const folder = join(root, 'shared/fullstack/recipes/references');
const is = { nextjs: existsSync(join(project, 'src/app')), hungarian: existsSync(join(project, 'src/words/hu.ts')) };
for (const name of readdirSync(folder)) {
  const file = join(folder, name);
  const text = await Bun.file(file).text();
  let now = text;
  for (const block of blocks(text)) {
    // jobs.ts and keep.ts are lists that have grown in the project.
    if (!block.title || !belongs(block, is) || /^src\/server\/(jobs|keep)\.ts$/.test(block.title)) continue;
    const made = await Bun.file(join(project, block.title)).text();
    now = now.replace(`"\n${block.body}\`\`\``, () => `"\n${made}\`\`\``);
  }
  if (now !== text) { await Bun.write(file, now); console.log(`✔ ${name} taken back`); }
}
