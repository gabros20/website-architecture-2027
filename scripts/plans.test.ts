// bun test scripts: which part of a plan counts as reading a whole table.
import { expect, test } from 'bun:test';
import { shape, whole } from './plans.ts';

const scan = (more: object) => ({ 'Node Type': 'Seq Scan', 'Relation Name': 'mugs', ...more });

test('a read of everything for some of it is found, however deep it is', () => {
  const plan = { 'Node Type': 'Limit', Plans: [{ 'Node Type': 'Sort', Plans: [scan({ Filter: "(owner = 'ada'::text)" })] }] };
  expect(whole(plan)).toEqual([{ table: 'mugs', filter: "(owner = 'ada'::text)" }]);
  // Somebody wants all of it, and gets it.
  expect(whole(scan({}))).toEqual([]);
});

test('an index helps only where it has a place to start', () => {
  const index = { 'Node Type': 'Index Scan', 'Relation Name': 'mugs', Filter: '(n > 1)' };
  expect(whole(index)).toHaveLength(1);
  expect(whole({ ...index, 'Index Cond': '(id = 1)' })).toEqual([]);
});

test('the same question with other values is one', () => {
  expect(shape("(owner = 'ada''s'::text) AND (at > '2026-12-31 10:00:00+00'::timestamp with time zone) AND (n = 12)")).toBe('(owner = ?) AND (at > ?) AND (n = ?)');
});
