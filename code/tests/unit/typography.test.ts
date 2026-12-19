import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typographyIssues } from '../../lib/typography.ts';

test('Hungarian text: „…” and – pass; straight quotes, -- and “ fail', () => {
  assert.deepEqual(typographyIssues('Azt mondta: „jó” – és ment.', 'hu'), []);
  assert.match(typographyIssues('Azt mondta: "jó"', 'hu')[0].message, /„…”/);
  assert.match(typographyIssues('egy -- kettő', 'hu')[0].message, /en dash/);
  assert.match(typographyIssues('“jó”', 'hu')[0].message, /English opening quote/);
});

test('English text: “…” and — pass; „ fails', () => {
  assert.deepEqual(typographyIssues('She said “good” — and left.', 'en'), []);
  assert.match(typographyIssues('„good”', 'en')[0].message, /Hungarian opening quote/);
});
