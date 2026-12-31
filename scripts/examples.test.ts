// bun test scripts: an example of a guide becomes a file that compiles, without guessing for the reader.
import { expect, test } from 'bun:test';
import { complete, examplesIn } from './examples.ts';

test('only what somebody copies is an example, not what the installer puts in', () => {
  const guide = 'A\n\n```ts\nawait give(db);\n```\n\n```ts into="a.ts" after="b"\nc,\n```\n';
  expect(examplesIn(guide)).toEqual([{ line: 3, text: 'await give(db);\n' }]);
});

test('a name is imported when it is used, not known in the example and not only a property', () => {
  const known = new Map([['give', '../access/store.server.ts'], ['newest', '../lists/page.server.ts'], ['id', './stage.ts'], ['from', './stage.ts'], ['drop', './stage.ts']]);
  const made = complete('import { hold } from "../holds/store.server.ts";\nconst id = 1; // drop it\nawait give(row.from, { from: 2 }, ...newest(id));', known);
  expect(made).toContain('import { give } from "../access/store.server.ts";');
  expect(made).toContain('import { newest } from "../lists/page.server.ts";');
  expect(made).not.toContain('stage.ts');
});
