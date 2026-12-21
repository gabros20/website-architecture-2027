import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadContentOrThrow } from '../../lib/content.ts';
import { RailSection } from '../../schema/page.ts';

const scripts = new Set(Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).scripts));
const content = loadContentOrThrow();
const step = { title: 'Check', text: 'Runs the checks.' };
const rail = (steps: object[]) => ({ id: 'ship', type: 'rail', heading: 'How a change ships', steps });

test('a rail step needs media or code, and code is at most 80 characters', () => {
  const ok = [{ ...step, code: 'pnpm check' }, { ...step, media: 'a' }, { ...step, code: 'git diff main' }];
  assert.ok(RailSection.safeParse(rail(ok)).success);
  assert.ok(!RailSection.safeParse(rail([step, ...ok.slice(0, 2)])).success);
  assert.ok(!RailSection.safeParse(rail([{ ...step, code: 'x'.repeat(81) }, ...ok.slice(0, 2)])).success);
});

test('every rail code value that starts with "pnpm " names a script in package.json', () => {
  const bad: string[] = [];
  for (const page of content.pages) {
    for (const [locale, p] of Object.entries(page.locales)) {
      for (const s of p.sections) {
        if (s.type !== 'rail') continue;
        for (const st of s.steps) {
          const m = st.code?.match(/^pnpm (\S+)/);
          if (m && !scripts.has(m[1])) bad.push(`${page.key}/${locale}/${s.id}: ${st.code}`);
        }
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('the check notices a pnpm command that is not a script', () => {
  const m = 'pnpm nonsense'.match(/^pnpm (\S+)/);
  assert.ok(m && !scripts.has(m[1]));
  assert.ok(scripts.has('check') && scripts.has('build') && scripts.has('test:site'));
});
