import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { blocksIn, draw, inPicture, wall } from './cover.ts';
import { root, templates } from './lib.ts';

const blocks = blocksIn(await Bun.file(join(root, 'docs/blocks.md')).text());

test('the cover finds every block and what it brings along', () => {
  const found = blocksIn('| [`booking`](x/README.md) | Booking a time | [holds](y.md), [jobs](z.md) | `/book` | `bookings` |\n| [`jobs`](z.md) | Work after the answer |   |   | `jobs` |\n| `no-link` | a | b |');
  expect(found).toEqual([{ name: 'booking', on: ['holds', 'jobs'] }, { name: 'jobs', on: [] }]);
  expect(new Set(blocks.map(({ name }) => name)).size).toBe(blocks.length);
});

test('every block is in the wall once, above what it stands on, and no row has a hole', () => {
  const bricks = wall(blocks, 24);
  expect(bricks.map(({ name }) => name).toSorted()).toEqual(blocks.map(({ name }) => name).toSorted());
  const row = new Map(bricks.map(({ name, row }) => [name, row]));
  for (const { name, on } of blocks) for (const one of on) expect(row.get(one)!).toBeLessThanOrEqual(row.get(name)!);
  for (let y = 0; y < bricks.at(-1)!.row; y++) expect(bricks.filter((one) => one.row === y).reduce((sum, { size }) => sum + size, 0)).toBe(24);
});

test('both pictures name every template and every block', () => {
  for (const look of ['light', 'dark'] as const) for (const { name } of blocks) expect(draw(blocks, look)).toContain(`>${name}</text>`);
  expect(inPicture(['jobs']).split(' ')).toEqual([...templates.map(({ id }) => id), 'jobs']);
});
