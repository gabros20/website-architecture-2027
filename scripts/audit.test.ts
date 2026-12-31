import { expect, test } from 'bun:test';
import { checksOf, resultsOf, wrong } from './audit.ts';

const checks = checksOf('- [ ] **AUTH-01 C** — Follow it.\n- [ ] **AUTH-02 B** — Trace it.\n');
const row = (cells: string) => wrong(checks, resultsOf(`| AUTH-01 | ${cells} |`), new Set(['1.2']));

test('a result needs evidence, and an open one a next step', () => {
  expect(checks.size).toBe(2);
  expect(row('5, blank | PASS |  | E3 | `store.test.ts`: refused |  | 2027-01-01')).toEqual([]);
  expect(row('5 | FAIL | P1 | E2 | It answers | 1.2 | 2027-01-01')).toEqual([]);
  expect(row('5 | PASS |  | E1 | The code looks right |  | 2027-01-01')[0]).toContain('nobody has run anything');
  expect(row('5 | FAIL |  | E2 | It answers | 1.2 | 2027-01-01')[0]).toContain('no severity');
  expect(row('5 | PARTIAL | P1 | E2 | Half of it |  | 2027-01-01')[0]).toContain('what comes next');
  expect(row('5 | FAIL | P1 | E2 | It answers | 1.3 | 2027-01-01')[0]).toContain("isn't there");
  expect(row('5 | GOOD |  | E2 | It answers |  | 2027-01-01')[0]).toContain('unknown status');
});
