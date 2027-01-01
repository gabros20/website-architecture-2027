import { expect, test } from 'bun:test';
import { under } from './load.ts';

test('half of the answers and nearly all of them, in whatever order they came', () => {
  const times = Array.from({ length: 100 }, (_, i) => 100 - i);
  expect([under(times, 0.5), under(times, 0.95), under([7], 0.95), under([], 0.5)]).toEqual([51, 96, 7, 0]);
});
