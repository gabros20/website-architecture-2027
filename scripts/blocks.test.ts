// bun test scripts: the facts about a block come from its code, and a block without its limits doesn't pass.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'bun:test';
import { root } from './lib.ts';
import { circle, factsOf, gaps, saysWhatChanges, twice } from './blocks.ts';
import { type Block, piecesOf, tablesIn } from '../shared/fullstack/scripts/blocks.ts';

const whole = `# Mugs\n\nWhy.\n\n## What is in it\n\n## Where it stops\n\n- No saucers.\n\n## Build on it\n\n- **A cup** is a mug.\n- **Keep:** the handle.\n\n## In your files\n\n\`\`\`ts into="src/a.ts" after="b"\nexport const a = 1;\n\`\`\`\n`;

test('a block has its sections, once and in order, and says what to keep', () => {
  expect(gaps(whole)).toEqual([]);
  expect(gaps(whole.replace('## Where it stops', '## Limits'))).toEqual(['needs "## Where it stops" once']);
  expect(gaps(whole.replace('- No saucers.', ''))).toEqual(['says nothing under "## Where it stops"']);
  expect(gaps(whole.replace('**Keep:**', 'Keep'))[0]).toContain('what to keep');
  expect(gaps(whole.replace('## Where it stops', 'X').replace('## Build on it', '## Where it stops').replace('X', '## Build on it'))[0]).toContain('another order');
  expect(gaps(whole.replace('## In your files', '## Where it stops'))).toEqual(['needs "## Where it stops" once']);
  expect(gaps(whole.split('## In your files')[0]!)).toEqual([]);
  // A heading inside of code is no section.
  expect(gaps(whole.replace('export const a = 1;', '## Build on it'))).toEqual([]);
});

test('what a block brings is read from its code', () => {
  const block = (name: string, files: Record<string, string>, readme = ''): [string, Block] => [name, { name, title: name, readme, files: Object.entries(files).map(([path, body]) => ({ path, body })), pieces: piecesOf(readme), sql: [], mark: '' }];
  const [mugs, shelf] = factsOf(new Map([
    block('mugs', {
      'src/features/mugs/mugs.test.ts': 'const only = pgTable("only_here", {});\n',
      'src/features/mugs/store.server.ts': 'import { hang } from "../shelf/store.server.ts";\nexport async function fill() {}\nexport const MOST = 3;\n',
      'src/features/mugs/tables.server.ts': 'export const mugs = pgTable(\n  "mugs", {});\n',
      'src/routes/_signed-in/mug.$id.tsx': '', 'src/routes/api/mugs.ts': '', 'src/features/mugs/jobs.server.ts': '',
    }, '```sh into=".env.example"\n# MUG_KEY=\n```\n'),
    block('shelf', { 'src/features/shelf/store.server.ts': 'export const hang = 1;\n' }),
  ]));
  expect(mugs).toMatchObject({ needs: ['shelf'], pages: ['/mug/<id> (signed in)'], addresses: ['/api/mugs'], tables: ['mugs'], settings: ['MUG_KEY'], calls: ['fill'], lists: ['jobs'] });
  expect(shelf!.needs).toEqual([]);
});

test('two blocks that need each other are found, also around a corner', () => {
  const one = (name: string, ...needs: string[]) => ({ name, needs });
  expect(circle([one('a', 'b'), one('b', 'c'), one('c')])).toBeNull();
  expect(circle([one('x', 'a'), one('a', 'b'), one('b', 'c'), one('c', 'a')])).toEqual(['a', 'b', 'c', 'a']);
});

test('two blocks with the same table, setting or address are found', () => {
  const one = (name: string, more: object) => ({ name, title: name, needs: [], pages: [], addresses: [], tables: [], settings: [], calls: [], lists: [], tests: [], ...more });
  expect(twice([one('a', { tables: ['mugs'], calls: ['fill'] }), one('b', { tables: ['cups'], calls: ['fill'] })])).toEqual([]);
  expect(twice([one('a', { settings: ['KEY'] }), one('b', { settings: ['KEY'] }), one('c', { addresses: ['/api/x'] }), one('d', { addresses: ['/api/x'] })])).toEqual(['a and b both have KEY (settings)', 'c and d both have /api/x (addresses)']);
});

test('a block with pages says what happens while one of them is open', () => {
  const open = (says: string) => whole.replace('\n## Build on it\n', `\n## While a page is open\n\n${says}\n## Build on it\n`);
  expect([whole, open(''), open('- **The mug breaks:** it says so.\n')].map(saysWhatChanges)).toEqual([false, false, true]);
});

// On macOS and Windows places.ts and Places.tsx next to each other lead to the wrong one.
test('no two files of a folder differ only in big and small letters', () => {
  const seen = new Map<string, string>();
  const twice: string[] = [];
  for (const path of new Bun.Glob('{shared,templates/*/src}/**/*.{ts,tsx}').scanSync({ cwd: root })) {
    const key = path.toLowerCase().replace(/\.tsx?$/, '');
    if (seen.has(key)) twice.push(`${seen.get(key)} and ${path}`);
    seen.set(key, path);
  }
  expect(twice).toEqual([]);
});

test('a job counts as one also when it is an async function', () => {
  expect(tablesIn('export async function mail() {}\nexport const tell = () => {};').names).toEqual(['mail', 'tell']);
});

test('the key for the agent at an alarm is the same in the block and in the service', () => {
  const key = (path: string) => /--may \S+ --dollars \S+ --agents incident/.exec(readFileSync(join(root, path), 'utf8'))?.[0];
  expect(key('shared/fullstack/blocks/ops/README.md')).toBeDefined();
  expect(key('shared/fullstack/blocks/ops/README.md')).toBe(key('templates/8-agent-service/README.md'));
});
