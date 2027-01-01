import { expect, test } from 'bun:test';
import { isFree, licenseOf, unclear } from './licenses.ts';

test('a choice is free when one side is, and two together when both are', () => {
  expect(['MIT', '(MIT OR GPL-3.0-or-later)', '(MIT AND Zlib)'].map(isFree)).toEqual([true, true, true]);
  expect(['GPL-3.0', 'AGPL-3.0-only', '(MIT AND GPL-3.0)', '(MIT OR GPL-3.0) AND AGPL-3.0', 'SEE LICENSE IN LICENSE.md', 'none', 'UNLICENSED', ''].filter(isFree)).toEqual([]);
});

test('what was looked at passes, and its neighbour does not', () => {
  const names = ['gsap', '@img/sharp-libvips-linux-x64', 'somebody-else'];
  expect(unclear(names.map((name) => ({ name, license: 'LGPL-3.0-or-later' }))).map(({ name }) => name)).toEqual(['somebody-else']);
});

test('old ways to write it are read too', () => {
  expect(licenseOf({ license: { type: 'MIT' } })).toBe('MIT');
  expect(licenseOf({ licenses: [{ type: 'GPL-3.0' }, { type: 'ISC' }] })).toBe('GPL-3.0 OR ISC');
  expect(licenseOf({})).toBe('none');
});
