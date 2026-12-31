// bun test scripts: a race that nobody ran must not look like one that was won.
import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { racesIn, wrongWith } from './races.ts';
import { root } from './lib.ts';

test('a skipped race is no success, and neither is a file without a test', () => {
  expect(wrongWith(0, ' 2 pass\n 0 fail\n')).toBeNull();
  expect(wrongWith(0, ' 1 pass\n 1 skip\n 0 fail\n')).toBe('was skipped');
  expect(wrongWith(0, ' 0 pass\n 0 fail\n')).toBe('was skipped');
  expect(wrongWith(1, ' 2 pass\n 0 fail\n')).toBe('failed');
});

test('it finds races and nothing that only sounds like one', () => {
  const found = racesIn(join(root, 'templates/7-ai-agents'));
  expect(found).toContain('./src/features/usage/race.test.ts');
  expect(found.filter((file) => !file.endsWith('/race.test.ts'))).toEqual([]);
});
