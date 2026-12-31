// bun scripts/recipes.ts <project> [--write]: puts every recipe into a full-stack project with the project's own
// `bun run add`. Its tests then say whether the recipes still work; the gate does this with a blank project.
// --write takes the files back into shared/fullstack/recipes/, after you changed or formatted them there.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { belongs, blocks } from '../shared/fullstack/scripts/add.ts';
import { root, run } from './lib.ts';

const project = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !existsSync(join(project, 'src/server/schema.ts'))) {
  console.error('usage: bun scripts/recipes.ts <a full-stack project> [--write]');
  process.exit(1);
}
if (!process.argv.includes('--write')) {
  if (!(await run('recipes in place', 'bun scripts/add.ts --all', project))) process.exit(1);
  // The files are formatted when they are written. A block that isn't formatted here would be in its own way after that.
  if (!(await run('a second time changes nothing', 'bun scripts/add.ts --all --dry-run | grep -q "Everything is there already"', project))) {
    console.error('  Put all blocks into a project, run bun fmt there, then: bun scripts/recipes.ts <project> --write');
    process.exit(1);
  }
  // What the blocks do to each other can only be tested where all of them are.
  await Bun.write(join(project, 'src/together.test.ts'), Bun.file(join(root, 'shared/fullstack/together/together.test.ts')));
  process.exit(0);
}

const folder = join(root, 'shared/fullstack/recipes/references');
const is = { nextjs: existsSync(join(project, 'src/app')), hungarian: existsSync(join(project, 'src/words/hu.ts')) };
const pieces = readdirSync(folder).flatMap((name) => blocks(readFileSync(join(folder, name), 'utf8')).filter((block) => block.into && belongs(block, is)));
for (const name of readdirSync(folder)) {
  const file = join(folder, name);
  const text = await Bun.file(file).text();
  let now = text;
  for (const block of blocks(text)) {
    // These are lists that have grown in the project.
    if (!block.title || !belongs(block, is) || /^src\/server\/(jobs|keep|repairs|rounds|watches)\.ts$/.test(block.title)) continue;
    // A project may have only some of the recipes.
    if (!existsSync(join(project, block.title))) continue;
    let made = await Bun.file(join(project, block.title)).text();
    // What another recipe has put into this file belongs to that one.
    for (const piece of pieces) if (piece.into === block.title) made = made.replace(made.includes(piece.body) ? piece.body : piece.body.trimEnd(), '');
    now = now.replace(`"\n${block.body}\`\`\``, () => `"\n${made}\`\`\``);
  }
  if (now !== text) { await Bun.write(file, now); console.log(`✔ ${name} taken back`); }
}
