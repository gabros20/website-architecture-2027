import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContentOrThrow, type Content } from '../../lib/content.ts';
import { FactSchema } from '../../schema/index.ts';
import { checkFacts, checkFactsMeasured, resolveFact, formatNumber, refPaths, factUses, shownPath } from '../../lib/facts.ts';

const base = loadContentOrThrow();
const report = { rows: [{ template: 'home', js: 5.6 * 1024, jsLater: 0, css: 0, lcpImage: null }], sharedCss: 0, scenes: {} };
const withFacts = (items: Content['facts']['items']): Content => ({ ...base, facts: { items } });
const fact = { id: 'x-js', value: 5.6, unit: 'KB' as const, asOf: '2026-12-21', source: 'templates/2-astro-vanilla/budgets.json', check: 'budget:home.js', label: { hu: 'Teszt', en: 'Test' } };

test('a fact needs an ISO date, a unit and a value (unless a count: check supplies it)', () => {
  assert.ok(FactSchema.safeParse(fact).success);
  assert.ok(!FactSchema.safeParse({ ...fact, asOf: '21 Dec' }).success);
  assert.ok(!FactSchema.safeParse({ ...fact, unit: 'kilobytes' }).success);
  assert.ok(!FactSchema.safeParse({ ...fact, value: undefined }).success);
  assert.ok(FactSchema.safeParse({ ...fact, value: undefined, check: 'count:scenes' }).success);
  assert.ok(!FactSchema.safeParse({ ...fact, check: 'whatever' }).success);
});

test('the shipped facts pass the static checks', () => {
  assert.deepEqual(checkFacts(base).filter((i) => i.level === 'error'), []);
});

test('resolveFact prints a decimal comma in Hungarian and a point in English; text overrides', () => {
  const c = withFacts([fact, { ...fact, id: 'range', value: 100, text: '99–100', unit: 'score' }]);
  assert.equal(resolveFact(c, 'x-js', 'hu').text, '5,6');
  assert.equal(resolveFact(c, 'x-js', 'en').text, '5.6');
  assert.equal(resolveFact(c, 'range', 'hu').text, '99–100');
  const rounded = withFacts([{ ...fact, text: '43.9' }]);
  assert.equal(resolveFact(rounded, 'x-js', 'hu').text, '43,9');
  assert.equal(resolveFact(rounded, 'x-js', 'en').text, '43.9');
  assert.equal(resolveFact(c, 'range', 'hu').unit, '');
  assert.throws(() => resolveFact(c, 'nope', 'en'), /Unknown fact/);
  assert.equal(formatNumber(1760.2, 'en'), '1,760.2');
});

test('a counted fact is counted, not stored', () => {
  const c = withFacts([{ ...fact, id: 'scenes', value: undefined, check: 'count:scenes', unit: 'count' }]);
  assert.ok(resolveFact(c, 'scenes', 'en').value >= 5);
});

test('measured check: equal passes, a stale number is named, a missing measurement fails', () => {
  assert.deepEqual(checkFactsMeasured(withFacts([fact]), report, undefined), []);
  const stale = checkFactsMeasured(withFacts([{ ...fact, value: 9.9 }]), report, undefined);
  assert.match(stale[0].message, /fact "x-js" is stale: stored 9\.9, the build measures 5\.6 \(budget:home\.js\)/);
  const none = checkFactsMeasured(withFacts([{ ...fact, check: 'budget:contact.js' }]), report, undefined);
  assert.match(none[0].message, /nothing for budget:contact\.js/);
});

test('a section naming an unknown fact is an error, and unused facts are one warning', () => {
  const page = base.pages.find((x) => x.key === 'contact')!; // a page that names no fact of its own
  const [locale, p] = Object.entries(page.locales)[0];
  const section = { id: 'f', type: 'figures' as const, heading: 'H', items: [{ label: 'a', fact: 'ghost' }, { label: 'b', fact: 'x-js' }] };
  const c: Content = { ...withFacts([fact]), pages: [{ ...page, locales: { ...page.locales, [locale]: { ...p, sections: [...p.sections, section] } } }] };
  const issues = checkFacts(c);
  assert.ok(issues.some((i) => i.level === 'error' && /unknown fact "ghost"/.test(i.message)));
  assert.equal(factUses(c).length, 2);
  assert.ok(!issues.some((i) => /not used by any section/.test(i.message)));
});

test('ledger refs split on commas and semicolons', () => {
  assert.deepEqual(refPaths('`templates/2-astro-vanilla/schema/`, templates/2-astro-vanilla/lib/; templates/2-astro-vanilla/tokens/'), ['templates/2-astro-vanilla/schema/', 'templates/2-astro-vanilla/lib/', 'templates/2-astro-vanilla/tokens/']);
});

test('a printed source is relative to the template', () => {
  assert.equal(shownPath('templates/2-astro-vanilla/budgets.json, templates/2-astro-vanilla/lib/'), 'budgets.json, lib/');
  assert.equal(shownPath('docs/architecture-final.md#appendix-a'), 'docs/architecture-final.md');
});
