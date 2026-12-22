import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceHashOf, lockTranslation } from '../../lib/i18n.ts';

test('source hash ignores the sourceHash field and changes with the content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'i18n-'));
  const a = join(dir, 'a.json');
  writeFileSync(a, JSON.stringify({ title: 'Kapcsolat', sourceHash: 'x' }));
  const h1 = sourceHashOf(a);
  writeFileSync(a, JSON.stringify({ title: 'Kapcsolat', sourceHash: 'y' }));
  assert.equal(sourceHashOf(a), h1);
  writeFileSync(a, JSON.stringify({ title: 'Kapcsolatok' }));
  assert.notEqual(sourceHashOf(a), h1);
});

test('lock writes the source hash into an MDX translation and keeps the body', () => {
  const dir = mkdtempSync(join(tmpdir(), 'i18n-'));
  mkdirSync(join(dir, 'w'));
  writeFileSync(join(dir, 'w/hu.mdx'), '---\ntitle: Cím\n---\nSzöveg „idézet”.\n');
  writeFileSync(join(dir, 'w/en.mdx'), '---\ntitle: "Title: with colon"\nsourceHash: PENDING\n---\nBody “quote”.\n');
  const hash = lockTranslation(dir, 'w/hu.mdx', 'w/en.mdx');
  const out = readFileSync(join(dir, 'w/en.mdx'), 'utf8');
  assert.match(out, new RegExp(`sourceHash: ${hash}`));
  assert.match(out, /Body “quote”\./);
  assert.match(out, /title: "Title: with colon"|title: 'Title: with colon'/, 'a value with ": " stays quoted');
});
