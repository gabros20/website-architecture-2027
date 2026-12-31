// bun test scripts: every recipe finds what it needs, in each kind of project. The gate also runs their code.
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { belongs, blocks, insert, merge } from '../shared/fullstack/scripts/add.ts';
import { root, takesBlocks, templates } from './lib.ts';

const made = mkdtempSync(join(tmpdir(), 'add-test-'));
afterAll(() => rmSync(made, { recursive: true, force: true }));
const folder = join(root, 'shared/fullstack/recipes/references');
const names = readdirSync(folder).map((file) => file.replace(/\.md$/, ''));
const run = (cwd: string, ...command: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync([process.execPath, ...command], { cwd });
  return { exitCode, said: stdout.toString() + stderr.toString() };
};
let projects = 0;
const start = (id: string, ...flags: string[]) => {
  const to = join(made, `${id}${flags.join('')}-${++projects}`);
  expect(run(root, 'scripts/new.ts', id, to, ...flags).exitCode).toBe(0);
  return to;
};

for (const { id } of templates.filter(takesBlocks))
  for (const flags of [[], ['--blank'], ['--english']])
    test(`${id} ${flags.join('')}: each recipe finds its place, alone and with all others`, () => {
      const to = start(id, ...flags);
      for (const wanted of [...names, '--all']) expect({ wanted, ...run(to, 'scripts/add.ts', wanted, '--dry-run') }).toMatchObject({ exitCode: 0, said: expect.not.stringContaining('By hand') });
    }, 60_000);

test('a file that says something else stops everything before anything is written', async () => {
  const to = start('5-nextjs-fullstack', '--blank');
  await Bun.write(join(to, 'src/features/jobs/clock.ts'), 'export const mine = true;\n');
  const before = [...new Bun.Glob('**/*').scanSync({ cwd: to })].length;
  const { exitCode, said } = run(to, 'scripts/add.ts', 'forms');
  expect([exitCode, said.includes('✖ src/features/jobs/clock.ts')]).toEqual([1, true]);
  expect([...new Bun.Glob('**/*').scanSync({ cwd: to })]).toHaveLength(before);
  expect(run(to, 'scripts/add.ts', 'nothing').said).toContain('There is no recipe "nothing"');
});

test('a table that has the name already stops everything too, and says where it is', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const table = (name: string, called: string) => `import { pgTable, text } from "drizzle-orm/pg-core";\nexport const ${name} = pgTable(\n  "${called}",\n  { id: text() },\n);\n`;
  await Bun.write(join(to, 'src/features/post/tables.server.ts'), table('sent', 'jobs'));
  expect(run(to, 'scripts/add.ts', 'forms', '--dry-run')).toMatchObject({ exitCode: 1, said: expect.stringContaining('✖ The table "jobs" is there already, in src/features/post/tables.server.ts') });
  await Bun.write(join(to, 'src/features/post/tables.server.ts'), table('jobs', 'sent'));
  expect(run(to, 'scripts/add.ts', 'forms', '--dry-run')).toMatchObject({ exitCode: 1, said: expect.stringContaining('✖ "jobs" is exported already, in src/features/post/tables.server.ts') });
  expect(readdirSync(join(to, 'src/features'))).not.toContain('jobs');
  await Bun.write(join(to, 'src/features/post/tables.server.ts'), table('sent', 'sent'));
  expect(run(to, 'scripts/add.ts', 'forms', '--dry-run').exitCode).toBe(0);
});

test('a block that is there belongs to its owner: a second run leaves it alone, and brings what is new', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  // As `add` leaves them, without its formatting and migrations.
  const said = run(to, 'scripts/add.ts', 'limits', '--dry-run').said;
  const file = 'src/features/limits/store.server.ts';
  expect(said).toContain(`+ ${file}`);
  await Bun.write(join(to, file), '// Changed by hand\n');
  expect(run(to, 'scripts/add.ts', 'limits', '--dry-run')).toMatchObject({ exitCode: 1, said: expect.stringContaining(`✖ ${file} is there already`) });
  const about = await Bun.file(join(to, 'template.json')).json();
  await Bun.write(join(to, 'template.json'), JSON.stringify({ ...about, recipes: { limits: '1.0.0' } }));
  const again = run(to, 'scripts/add.ts', 'limits', '--dry-run');
  expect([again.exitCode, again.said.includes(file), again.said.includes('+ src/features/limits/tables.server.ts')]).toEqual([0, false, true]);
});

test('SQL that Drizzle cannot write becomes a migration of its own, once', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const line = 'drizzle/…_one_at_a_time.sql';
  expect(run(to, 'scripts/add.ts', 'booking', '--dry-run').said).toContain(line);
  await Bun.write(join(to, 'drizzle/0009_one_at_a_time.sql'), '');
  expect(run(to, 'scripts/add.ts', 'booking', '--dry-run').said).not.toContain(line);
});

test('the same file in two recipes is the same', () => {
  for (const nextjs of [true, false]) {
    const seen = new Map<string, string>();
    for (const name of names)
      for (const block of blocks(readFileSync(join(folder, `${name}.md`), 'utf8')))
        if (block.title && belongs(block, { nextjs, hungarian: true })) {
          expect([name, block.title, seen.get(block.title) ?? block.body]).toEqual([name, block.title, block.body]);
          seen.set(block.title, block.body);
        }
  }
});

describe('a piece for a file that exists', () => {
  const text = 'a\nplugins: [last()]\nb\n';
  test('goes beside a line, or into one', () => {
    expect(insert(text, { after: 'a', body: 'new\n' })).toBeNull(); // "a" is in "last" too
    expect(insert(text, { before: 'b', body: 'new\n' })).toBe('a\nplugins: [last()]\nnew\nb\n');
    expect(insert(text, { after: 'plugins: [', body: 'mine(), \n' })).toBe('a\nplugins: [mine(), last()]\nb\n');
  });
  test('goes in once', () => {
    const once = insert(text, { before: 'b', body: 'new\n' })!;
    expect(insert(once, { before: 'b', body: 'new\n' })).toBe(once);
  });
  test('of JSON adds what is missing and changes nothing', () => {
    expect(merge({ pages: ['/'], port: 1 }, { pages: ['/', '/contact'], port: 2, more: { a: 1 } })).toEqual({ pages: ['/', '/contact'], port: 1, more: { a: 1 } });
  });
});
