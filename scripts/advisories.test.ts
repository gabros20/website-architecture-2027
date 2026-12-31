import { expect, test } from 'bun:test';
import { holesIn, judge } from './advisories.ts';

const url = (id: string) => `https://github.com/advisories/${id}`;
const bad = { url: url('GHSA-aaaa-bbbb-cccc'), title: 'Reads any file', severity: 'high' };
const small = { url: url('GHSA-dddd-eeee-ffff'), title: 'Slow', severity: 'moderate' };

test('both package managers say the same', () => {
  const bun = holesIn(JSON.stringify({ left: [bad], right: [small] }));
  const pnpm = holesIn(JSON.stringify({ actions: [], advisories: { 1: { ...bad, module_name: 'left' }, 2: { ...small, module_name: 'right' } } }));
  expect(bun).toEqual(pnpm);
  expect(bun[0]).toEqual({ id: 'GHSA-aaaa-bbbb-cccc', package: 'left', title: 'Reads any file', severity: 'high' });
});

test('no answer is not "nothing found"', () => {
  for (const said of ['', 'offline', '{"error":{"code":"ENOTFOUND"}}']) expect(() => holesIn(said)).toThrow();
});

test('a new hole stops from "high" on, a reason is for one hole, and old reasons are named', () => {
  const holes = holesIn(JSON.stringify({ left: [bad, small] }));
  expect(judge(holes, {})).toMatchObject({ stops: [{ severity: 'high' }], named: [{ severity: 'moderate' }], gone: [] });
  expect(judge(holes, { 'GHSA-aaaa-bbbb-cccc': 'only our own files' }).stops).toEqual([]);
  expect(judge(holes, { left: 'the whole package' })).toMatchObject({ stops: [{ package: 'left' }], gone: ['left'] });
});
