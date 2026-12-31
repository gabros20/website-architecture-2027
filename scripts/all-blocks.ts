// bun scripts/all-blocks.ts <project> [--write]: puts every block into a full-stack project with the project's own
// `bun run add`. Its tests then say whether they still work; the gate does this with a blank project.
// --write takes the files back into shared/fullstack/blocks/, after you changed or formatted them there.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { forProject, LISTS, planFor, projectAt, readBlocks } from '../shared/fullstack/scripts/blocks.ts';
import { compile } from './examples.ts';
import { root, run } from './lib.ts';

const project = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !existsSync(join(project, 'src/server/schema.ts'))) {
  console.error('usage: bun scripts/all-blocks.ts <a full-stack project> [--write]');
  process.exit(1);
}
if (!process.argv.includes('--write')) {
  if (!(await run('blocks in place', 'bun scripts/add.ts --all', project))) process.exit(1);
  // The files are formatted when they are written. One that isn't formatted here would count as changed by its owner.
  const { exitCode, stdout } = Bun.spawnSync(['bun', 'scripts/add.ts', '--status'], { cwd: project });
  const twice = Bun.spawnSync(['bun', 'scripts/add.ts', '--all', '--dry-run'], { cwd: project }).stdout.toString();
  if (exitCode || !twice.includes('Everything is there already')) {
    console.error(`${stdout.toString()}${twice}✖ a second run finds something to do`);
    process.exit(1);
  }
  // As if the run had been stopped at its very end: the next one recognises everything that it did.
  const all = readBlocks(join(root, 'shared/fullstack/blocks'));
  const { files, sql, problems } = planFor(project, all, [...all.keys()], { adding: [...all.keys()] });
  if (files.size || sql.length || problems.length) {
    console.error(`${[...files.keys(), ...sql.map(({ name }) => name), ...problems].join('\n')}\n✖ after a stop the next run would do these again`);
    process.exit(1);
  }
  if (!(await compile(project))) process.exit(1);
  // What the blocks do to each other can only be tested where all of them are.
  for (const name of ['together', 'whose']) await Bun.write(join(project, `src/${name}.test.ts`), Bun.file(join(root, `shared/fullstack/together/${name}.test.ts`)));
}

const folder = join(root, 'shared/fullstack/blocks');
const is = projectAt(project);
if (!is.hungarian) throw new Error('This project has one language, and the blocks have two. Use one made with --blank.');
const blocks = [...readBlocks(folder).values()].map((block) => forProject(block, is));
const pieces = blocks.flatMap((block) => block.pieces);
const changed: string[] = [];
for (const { name, files } of blocks)
  for (const { path, only, body } of files) {
    // Lists grow in the project, and a project may have only some of the blocks.
    if (path in LISTS || !existsSync(join(project, path))) continue;
    let made = await Bun.file(join(project, path)).text();
    // What another block has put into this file belongs to that one.
    for (const piece of pieces) if (piece.into === path) made = made.replace(made.includes(piece.body) ? piece.body : piece.body.trimEnd(), '');
    if (made === body) continue;
    changed.push(`${name}/files${only ? `.${only}` : ''}/${path}`);
    if (process.argv.includes('--write')) await Bun.write(join(folder, changed.at(-1)!), made);
  }
for (const path of changed) console.log(`${process.argv.includes('--write') ? '✔ taken back' : '✖ not formatted, take it back with --write'}: ${path}`);
process.exit(changed.length && !process.argv.includes('--write') ? 1 : 0);
