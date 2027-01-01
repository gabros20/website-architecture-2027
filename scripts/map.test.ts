import { expect, test } from 'bun:test';
import { codeIn, gone, mapOf, unsaid } from './map.ts';

const ends = (files: Record<string, string>) => mapOf('t', new Map(Object.entries(files))).ends.map(({ kind, what, says }) => `${kind} ${what} ${says}`);
const jobs = 'src/features/mail/jobs.server.ts';
const store = 'src/features/shop/store.server.ts';

test('a job that is queued has to be done by somebody, and the other way round', () => {
  expect(ends({ [jobs]: 'export const sendIt = () => {};', [store]: 'await later(tx, "sendThat", { id });' })).toEqual([
    'job sendThat is queued, and nothing does it',
    'job sendIt can be done, and nobody queues it',
    'export sendIt is given, and nobody in here takes it',
  ]);
  const list = { 'src/server/jobs.ts': `export * from "../features/mail/jobs.server.ts";`, [jobs]: 'export const sendIt = () => {};' };
  expect(ends({ ...list, [store]: 'await later(tx, "sendIt", { id });' })).toEqual([]);
  // Words about a job are no job.
  expect(ends({ ...list, [store]: '// later(tx, "sendIt", { id })' })).toEqual(['job sendIt can be done, and nobody queues it']);
});

test('a setting that nobody reads does nothing, whatever .env.example says about it', () => {
  const env = { '.env.example': 'USED=\n# LOST=\n', 'package.json': '{ "config": { "LOST": "x" } }', 'deploy/compose.yml': 'LOST: ${LOST:-}', 'src/server/env.server.ts': '  USED: z.optional(z.string()),\n  LOST: z.optional(z.string()),\n' };
  expect(ends({ ...env, [store]: 'const { USED } = env();' })).toEqual(['setting LOST can be set, and nobody reads it']);
});

test('a table that only fills up, or that nobody fills, is seen', () => {
  const table = { 'src/features/shop/tables.server.ts': 'export const orders = pgTable("orders", {});' };
  const use = (body: string) => ends({ ...table, [store]: `import { orders } from "./tables.server.ts";\n${body}` });
  expect(use('await db.insert(orders).values({});')).toEqual(['table orders is filled, and nobody reads it']);
  expect(use('await db.select().from(orders);')).toEqual(['table orders is read, and no insert fills it']);
  expect(use('await db.insert(orders).values({}); await db.select().from(orders);')).toEqual([]);
  // Throwing away what is old is no reading.
  const keep = { 'src/features/shop/keep.server.ts': 'import { orders } from "./tables.server.ts";\nexport const old = { column: orders.at, days: 9 };' };
  expect(ends({ ...table, ...keep, [store]: 'import { orders } from "./tables.server.ts";\nawait db.insert(orders).values({});' })).toContain('table orders is filled, and nobody reads it');
  expect(ends(table)).toContain('table orders is there, and nobody uses it');
});

test('an address of ours that the code asks for has a route', () => {
  const ask = { 'src/routes/api/files/$id.ts': '', [store]: 'fetch(`/api/files/${id}`); fetch("/api/file");' };
  expect(ends(ask)).toEqual(['address /api/file is asked for, and no route answers']);
});

test('parts are tied by what they call, and a test ties nothing', () => {
  const files = { 'src/features/a/store.server.ts': 'export const give = 1;', 'src/features/b/store.server.ts': 'import { give } from "../a/store.server.ts";', 'src/features/c/c.test.ts': 'import { give } from "../a/store.server.ts";' };
  expect(mapOf('t', new Map(Object.entries(files))).ties).toEqual([{ from: 'b', to: 'a', how: 'calls', what: 'give', at: 'src/features/b/store.server.ts:1' }]);
});

test('what a block offers stands in its README, as code', () => {
  const end = { kind: 'export' as const, what: 'since', part: 'access', at: '', says: '' };
  const readme = (words: string) => new Map([['access', { readme: `# A\n\n${words}\n\n## What is in it\n\n\`since\`\n\n## Where it stops\n` }]]);
  expect(unsaid([end], readme('Open since Monday.'))).toEqual([end]);
  expect(unsaid([end], readme('`since(db)` says when.'))).toEqual([]);
  expect(codeIn('a `b` c\n```ts\nd\n```\n')).toBe('`b`\n```ts\nd\n```');
});

test('a document names no function that is gone', () => {
  expect(gone('`openIt()` and `give(db)`, and `also this (here)`', new Set(['give']))).toEqual(['openIt']);
});

test('a feature plugs itself into a list, and the list needs none of them', () => {
  const files = { 'src/server/jobs.ts': `export * from "../features/mail/jobs.server.ts";`, [jobs]: 'export const sendIt = () => {};', [store]: 'later(tx, "sendIt", {})' };
  expect(mapOf('t', new Map(Object.entries(files))).ties.map(({ from, to, how }) => `${from} ${how} ${to}`)).toEqual(['mail list base', 'shop job mail']);
});
