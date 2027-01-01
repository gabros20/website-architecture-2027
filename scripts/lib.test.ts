// bun test scripts: what a push has to test. A change that tests nothing is how something broken gets to main.
import { expect, test } from 'bun:test';
import { affected, remade, takesBlocks, templates } from './lib.ts';

const ids = (some: { id: string }[]) => some.map(({ id }) => id);
const all = ids(templates.filter((t) => t.demo));

test('a template is tested when its files change, or what its blank project is made of', () => {
  expect(ids(affected(['templates/6-ai-chat/src/a.ts']))).toEqual(['6-ai-chat']);
  expect(ids(affected(['shared/blank/6-ai-chat/a.ts']))).toEqual(['6-ai-chat']);
  expect(ids(affected(['shared/blank/share.png']))).toEqual(all);
  expect(affected(['docs/tasks.md', 'wiki/README.md', 'scripts/tasks.ts'])).toEqual([]);
});

test('what makes a project is tested with the projects that it makes', () => {
  for (const file of ['scripts/new.ts', 'scripts/lib.ts', 'scripts/gate.ts']) expect(ids(remade([file]))).toEqual(all);
  for (const file of ['all-blocks', 'broken', 'plans', 'races', 'restores'].map((one) => `scripts/${one}.ts`)) expect(ids(remade([file]))).toEqual(ids(templates.filter(takesBlocks)));
  expect(remade(['scripts/tasks.ts', 'scripts/add.test.ts'])).toEqual([]);
});

test('in the manifest a new version tests nothing, and another list of files does', () => {
  const [before, chat] = [structuredClone(templates), (some: typeof templates) => some.find((t) => t.id === '6-ai-chat')!];
  chat(before).version = '0.0.1';
  expect(remade(['templates.json'], before)).toEqual([]);
  chat(before).demo = [];
  expect(ids(remade(['templates.json'], before))).toEqual(['6-ai-chat']);
  // Nobody knows how it was.
  expect(ids(remade(['templates.json'], null))).toEqual(all);
});
