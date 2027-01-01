// bun test scripts: every block finds what it needs, in each kind of project. The gate also runs their code.
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forProject, hash, insert, merge, readBlocks } from '../shared/fullstack/scripts/blocks.ts';
import { root, takesBlocks, templates } from './lib.ts';

const made = mkdtempSync(join(tmpdir(), 'add-test-'));
afterAll(() => rmSync(made, { recursive: true, force: true }));
const blocks = readBlocks(join(root, 'shared/fullstack/blocks'));
const names = [...blocks.keys()];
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
    test(`${id} ${flags.join('')}: each block finds its place, alone and with all others`, () => {
      const to = start(id, ...flags);
      for (const wanted of [...names, '--all']) expect({ wanted, ...run(to, 'scripts/add.ts', wanted, '--dry-run') }).toMatchObject({ exitCode: 0, said: expect.not.stringContaining('no place') });
    }, 60_000);

test('no block writes outside the project', () => {
  const paths = [...blocks.values()].flatMap(({ files, pieces }) => [...files.map(({ path }) => path), ...pieces.map(({ into }) => into)]);
  expect(paths.length).toBeGreaterThan(100);
  expect(paths.filter((path) => path.startsWith('/') || path.split('/').includes('..'))).toEqual([]);
});

test('a file that says something else stops everything before anything is written', async () => {
  const to = start('5-nextjs-fullstack', '--blank');
  await Bun.write(join(to, 'src/features/jobs/clock.ts'), 'export const mine = true;\n');
  const before = [...new Bun.Glob('**/*').scanSync({ cwd: to })].length;
  const { exitCode, said } = run(to, 'scripts/add.ts', 'forms');
  expect([exitCode, said.includes('✖ src/features/jobs/clock.ts')]).toEqual([1, true]);
  expect([...new Bun.Glob('**/*').scanSync({ cwd: to })]).toHaveLength(before);
  expect(run(to, 'scripts/add.ts', 'nothing').said).toContain('There is no block or option "nothing"');
  // Mistyped, this would have written everything.
  expect(run(to, 'scripts/add.ts', 'forms', '--dryrun')).toMatchObject({ exitCode: 1, said: expect.stringContaining('"--dryrun"') });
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
  await Bun.write(join(to, 'template.json'), JSON.stringify({ ...about, blocks: { limits: { version: '1.0.0', mark: 'old', files: { [file]: hash('something else') } } } }));
  const again = run(to, 'scripts/add.ts', 'limits', '--dry-run');
  expect(run(to, 'scripts/status.ts').said).toBe(`limits       from 1.0.0, 1 files, 1 changed by you. .agents/skills/blocks/ has another version of it\n  ~ ${file}\n`);
  expect([again.exitCode, again.said.includes(file), again.said.includes('+ src/features/limits/tables.server.ts')]).toEqual([0, false, true]);
});

test('SQL that Drizzle cannot write becomes a migration of its own, once', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const line = 'drizzle/…_one_at_a_time.sql';
  expect(run(to, 'scripts/add.ts', 'booking', '--dry-run').said).toContain(line);
  // One with this name and nothing in it is what an installation leaves that was stopped. The rule isn't there.
  const journal = join(to, 'drizzle/meta/_journal.json');
  const { entries, ...rest } = await Bun.file(journal).json();
  await Bun.write(journal, JSON.stringify({ ...rest, entries: [...entries, { ...entries.at(-1), idx: 9, tag: '0009_one_at_a_time' }] }));
  await Bun.write(join(to, 'drizzle/0009_one_at_a_time.sql'), '-- Custom SQL migration file, put your code below! --');
  expect(run(to, 'scripts/add.ts', 'booking', '--dry-run').said).toContain(line);
  await Bun.write(join(to, 'drizzle/0009_one_at_a_time.sql'), blocks.get('holds')!.sql[0]!.body);
  expect(run(to, 'scripts/add.ts', 'booking', '--dry-run').said).not.toContain(line);
  rmSync(join(to, 'drizzle/0009_one_at_a_time.sql'));
  expect(run(to, 'scripts/add.ts', 'booking', '--dry-run')).toMatchObject({ exitCode: 1, said: expect.stringContaining('only half written: 0009_one_at_a_time.sql') });
});

test('SQL that has changed in a block that is here is said, and never put in beside the old one', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const about = await Bun.file(join(to, 'template.json')).json();
  await Bun.write(join(to, 'template.json'), JSON.stringify({ ...about, blocks: { holds: { version: '1.0.0', mark: 'old', files: {} } } }));
  const { said } = run(to, 'scripts/add.ts', 'booking', '--dry-run');
  expect(said).not.toContain('_one_at_a_time.sql');
  expect(said).toContain('! sql/one_at_a_time.sql of "holds" has changed since it came');
});

test('a place that is gone from your file stops everything, unless you do it by hand', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const words = join(to, 'src/words/en.ts');
  await Bun.write(words, (await Bun.file(words).text()).replace('  problems: {', '  problems: Object.assign({}, mine, {'));
  const before = [...new Bun.Glob('**/*').scanSync({ cwd: to, dot: true })].length;
  const { exitCode, said } = run(to, 'scripts/add.ts', 'access');
  expect([exitCode, said.includes('no place any more'), said.includes('src/words/en.ts, after `  problems: {`'), said.includes('Nothing was changed')]).toEqual([1, true, true, true]);
  expect([...new Bun.Glob('**/*').scanSync({ cwd: to, dot: true })]).toHaveLength(before);
  expect(run(to, 'scripts/add.ts', 'access', '--by-hand', '--dry-run').exitCode).toBe(0);
});

test('a run that was stopped is said, and the next one goes on with all of it', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const about = await Bun.file(join(to, 'template.json')).json();
  await Bun.write(join(to, 'template.json'), JSON.stringify({ ...about, adding: ['limits'] }));
  for (const { path, body } of blocks.get('limits')!.files.slice(0, 1)) await Bun.write(join(to, path), body);
  expect(run(to, 'scripts/status.ts')).toMatchObject({ exitCode: 1, said: expect.stringContaining('Not finished: limits') });
  const { exitCode, said } = run(to, 'scripts/add.ts', 'history', '--dry-run');
  expect([exitCode, said.includes('goes on with limits'), said.includes('Would add limits, history')]).toEqual([0, true, true]);
});

test('blocks diff says who changed what: you, the block, or both', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const at = (name: string) => `src/features/limits/${name}`;
  const store = blocks.get('limits')!.files.find(({ path }) => path.endsWith('store.server.ts'))!.body;
  const table = blocks.get('limits')!.files.find(({ path }) => path.endsWith('tables.server.ts'))!.body;
  const about = await Bun.file(join(to, 'template.json')).json();
  /** `had` is what the block brought, `mine` is what stands there now. */
  const says = async (files: Record<string, { had: string; mine?: string }>) => {
    for (const [name, { mine }] of Object.entries(files)) {
      if (mine === undefined) rmSync(join(to, at(name)), { force: true });
      else await Bun.write(join(to, at(name)), mine);
    }
    await Bun.write(join(to, 'template.json'), JSON.stringify({ ...about, blocks: { limits: { version: '1.0.0', mark: 'old', files: Object.fromEntries(Object.entries(files).map(([name, { had }]) => [at(name), hash(had)])) } } }));
    const { exitCode, said } = run(to, 'scripts/status.ts', 'diff', 'limits');
    expect(exitCode).toBe(0);
    return said;
  };
  const same = { had: table, mine: table };
  const yours = await says({ 'tables.server.ts': same, 'store.server.ts': { had: store, mine: `${store}// mine\n` } });
  expect(yours).toContain(`${at('store.server.ts')}: changed by you`);
  expect(yours).toContain('+// mine');
  const theirs = await says({ 'tables.server.ts': same, 'store.server.ts': { had: 'old\n', mine: 'old\n' } });
  expect(theirs).toContain(`${at('store.server.ts')}: new in the block`);
  expect(theirs).toMatch(/^-old$/m);
  expect(await says({ 'tables.server.ts': same, 'store.server.ts': { had: 'old\n', mine: 'mine\n' } })).toContain(`${at('store.server.ts')}: changed by you and in the block`);
  expect(await says({ 'tables.server.ts': same, 'store.server.ts': { had: store } })).toContain(`${at('store.server.ts')}: you took it out`);
  expect(await says({ 'tables.server.ts': same })).toContain(`${at('store.server.ts')}: new in the block`);
  expect(run(to, 'scripts/status.ts', 'diff', 'jobs')).toMatchObject({ exitCode: 1, said: expect.stringContaining('"jobs" is not here') });
});

test('blocks uses says who calls a block, and what goes with it', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const put = async (name: string) => {
    const { files } = forProject(blocks.get(name)!, { kinds: new Set(['tanstack']), hungarian: true });
    for (const { path, body } of files) await Bun.write(join(to, path), body);
    return [name, { version: '1.0.0', mark: '', files: Object.fromEntries(files.map(({ path, body }) => [path, hash(body)])) }];
  };
  const about = await Bun.file(join(to, 'template.json')).json();
  await Bun.write(join(to, 'template.json'), JSON.stringify({ ...about, blocks: Object.fromEntries([await put('limits'), await put('jobs'), await put('forms')]) }));
  await Bun.write(join(to, 'src/features/own/ask.server.ts'), 'import { allow } from "../limits/store.server.ts";\nimport { mine } from "./store.server.ts";\n');
  await Bun.write(join(to, 'src/server/schema.ts'), `${await Bun.file(join(to, 'src/server/schema.ts')).text()}export * from "../features/limits/tables.server.ts";\n`);
  const { exitCode, said } = run(to, 'scripts/status.ts', 'uses', 'limits');
  expect(exitCode).toBe(0);
  expect(said).toMatch(/^ {2}forms +src\/features\/forms\/store.server.ts: allow$/m);
  // A file of the same name beside it isn't this one.
  expect(said).not.toContain('allow, mine');
  expect(said).toMatch(/^ {2}yours +src\/features\/own\/ask.server.ts: allow$/m);
  expect(said).toContain('src/server/schema.ts');
  expect(said).toContain('limits');
  const jobs = run(to, 'scripts/status.ts', 'uses', 'forms').said;
  expect(jobs).toContain('Nobody else calls it');
  expect(jobs).toContain('messages');
});

test('another version of a package that you have already is said, and yours stays', async () => {
  const to = start('5-tanstack-start-fullstack', '--blank');
  const pkg = await Bun.file(join(to, 'package.json')).json();
  await Bun.write(join(to, 'package.json'), JSON.stringify({ ...pkg, dependencies: { ...pkg.dependencies, nodemailer: '1.0.0' } }));
  expect(run(to, 'scripts/add.ts', 'smtp', '--dry-run').said).toContain('You have nodemailer 1.0.0, and smtp was tested with');
});

test('every page in a sitemap is one that the block has here', () => {
  for (const kinds of [['nextjs'], ['tanstack'], ['tanstack', 'ai']]) {
    const { files, pieces } = forProject(blocks.get('selling')!, { kinds: new Set(kinds), hungarian: true });
    const sells = (path: string) => [...pieces.filter(({ into }) => into === path), ...files.filter((file) => file.path === path)].map(({ body }) => body).join('');
    const listed = [...pieces.filter(({ into }) => into.includes('sitemap')).map(({ body }) => body).join('').matchAll(/"\/buy\/(\w+)"/g)].map(([, id]) => id!);
    expect(listed).toContain('course');
    for (const id of listed) expect([kinds, id, new RegExp(`^  ${id}: {`, 'm').test(sells('src/features/selling/products.ts'))]).toEqual([kinds, id, true]);
  }
});

test('the same file in two blocks is the same', () => {
  const seen = new Map<string, string>();
  for (const { name, files } of blocks.values())
    for (const { path, only = '', body } of files) {
      expect([name, path, seen.get(only + path) ?? body]).toEqual([name, path, body]);
      seen.set(only + path, body);
    }
});

describe('a piece for a file that exists', () => {
  const text = 'a\nplugins: [last()]\nb\n';
  test('goes beside a line, or into one', () => {
    expect(insert(text, { after: 'a', body: 'new\n' })).toBeNull(); // "a" is in "last" too
    expect(insert(text, { before: 'b', body: 'new\n' })).toBe('a\nplugins: [last()]\nnew\nb\n');
    expect(insert(text, { after: 'plugins: [', body: 'mine(), \n' })).toBe('a\nplugins: [mine(), last()]\nb\n');
  });
  test('of whole lines never cuts a line in two', () => {
    expect(insert(text, { after: 'plugins: [', body: '      mine(),\n' })).toBeNull();
    expect(insert(text, { after: 'plugins', body: 'one\ntwo\n' })).toBeNull();
    expect(insert(text, { before: 'last()', body: '  mine(),\n' })).toBeNull();
    expect(insert(text, { after: 'plugins: [last()]', body: '  mine(),\n' })).toBe('a\nplugins: [last()]\n  mine(),\nb\n');
  });
  test('is recognised after the formatter put it on two lines', () => {
    const long = { after: 'a: {', body: '  sentence: "A long one that ends here.",\n' };
    const wrapped = 'a: {\n  sentence:\n    "A long one that ends here.",\n}\n';
    expect(insert(wrapped, long)).toBe(wrapped);
  });
  test('of one word is only there when it stands beside its place', () => {
    const word = { before: ' function y(', body: ' async\n' };
    const once = '// not async\nexport async function y(\n';
    expect(insert('// not async\nexport function y(\n', word)).toBe(once);
    expect(insert(once, word)).toBe(once);
  });
  test('goes in once', () => {
    const once = insert(text, { before: 'b', body: 'new\n' })!;
    expect(insert(once, { before: 'b', body: 'new\n' })).toBe(once);
  });
  test('of JSON adds what is missing and changes nothing', () => {
    expect(merge({ pages: ['/'], port: 1 }, { pages: ['/', '/contact'], port: 2, more: { a: 1 } })).toEqual({ pages: ['/', '/contact'], port: 1, more: { a: 1 } });
  });
});
