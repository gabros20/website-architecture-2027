// What docs/audits/foundation.md says about the checks of docs/foundation-audit.md.
//   bun run audit            how far it is, and what is open and dangerous
//   bun run audit AUTH       the results of one area, or of one check (AUTH-06)
//   bun run audit 1.9        the checks that a card of the board is about
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib.ts';
import { type Board, cards } from './tasks.ts';

const STATUSES = ['PASS', 'FAIL', 'PARTIAL', 'UNVERIFIED', 'N/A', 'DEFERRED'];
const OPEN = ['FAIL', 'PARTIAL', 'UNVERIFIED'];
export interface Result { check: string; scope: string; status: string; severity: string; evidence: string; saw: string; open: string; date: string }

export const checksOf = (list: string) => new Map([...list.matchAll(/^- \[ \] \*\*([A-Z]+-\d\d) ([BCD])\*\*/gm)].map(([, id, kind]) => [id!, kind!]));
export const resultsOf = (report: string): Result[] =>
  [...report.matchAll(/^\| ([A-Z]+-\d\d) \|(.*)\|$/gm)].map(([, check, rest]) => {
    const [scope = '', status = '', severity = '', evidence = '', saw = '', open = '', date = ''] = rest!.split(' | ').map((cell) => cell.trim());
    return { check: check!, scope, status, severity, evidence, saw, open, date };
  });

/** What is wrong with the report. A word without evidence is no result, and what is open has a card or says why not. */
export function wrong(checks: Map<string, string>, results: Result[], known: Set<string>): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const { check, scope, status, severity, evidence, saw, open, date } of results) {
    const name = `${check} (${scope})`;
    if (!checks.has(check)) errors.push(`${name} is no check`);
    if (seen.has(name)) errors.push(`${name} is there twice`);
    seen.add(name);
    if (!STATUSES.includes(status)) errors.push(`${name} has the unknown status "${status}"`);
    if (!/^E[0-4]$/.test(evidence) || !saw || !/^\d{4}-\d\d-\d\d$/.test(date)) errors.push(`${name} needs evidence, what was seen, and a date`);
    if (status === 'PASS' && !['E2', 'E3', 'E4'].includes(evidence)) errors.push(`${name} passes, and nobody has run anything (${evidence})`);
    if (status === 'FAIL' && evidence === 'E0') errors.push(`${name} fails, and that is only a claim`);
    if (OPEN.includes(status) && !/^P[012]$/.test(severity)) errors.push(`${name} is open and has no severity`);
    if (OPEN.includes(status) && !open) errors.push(`${name} is open and says nothing about what comes next`);
    for (const [card] of open.matchAll(/\b\d\.\d+\b/g)) if (!known.has(card)) errors.push(`${name} names the card ${card}, which isn't there`);
  }
  return errors;
}

const read = (path: string) => readFileSync(join(root, path), 'utf8');
export function look() {
  const list = read('docs/foundation-audit.md');
  const [checks, results] = [checksOf(list), resultsOf(read('docs/audits/foundation.md'))];
  const all = cards(JSON.parse(read('docs/tasks.json')) as Board);
  const errors = wrong(checks, results, new Set(all.map(({ id }) => id)));
  // A result that waits for a card is looked at again when the card is done.
  for (const { check, scope, status, open } of results)
    if (OPEN.includes(status)) for (const [card] of open.matchAll(/\b\d\.\d+\b/g)) if (['built', 'done', 'dropped'].includes(all.find(({ id }) => id === card)?.state ?? '')) errors.push(`${check} (${scope}) still waits for ${card}, which is finished: look at it again`);
  if (!list.includes(`${checks.size} checks`)) errors.push(`docs/foundation-audit.md has ${checks.size} checks and says another number`);
  return { checks, results, errors: errors.map((error) => `docs/audits/foundation.md: ${error}`) };
}

if (import.meta.main) {
  const { checks, results, errors } = look();
  const wanted = process.argv[2];
  const line = ({ check, scope, status, severity, evidence, saw, open }: Result) => `${check.padEnd(9)}${status.padEnd(11)}${severity.padEnd(3)}${evidence} ${scope}\n    ${saw}${open ? `\n    next: ${open}` : ''}`;
  if (wanted) {
    const found = results.filter(({ check, open }) => check === wanted || check.startsWith(`${wanted}-`) || new RegExp(`\\b${wanted.replace('.', '\\.')}\\b(?!\\.?\\d)`).test(open));
    console.log(found.map(line).join('\n') || `Nothing about ${wanted} yet`);
  } else {
    const areas = Map.groupBy(checks.keys(), (id) => id.split('-')[0]!);
    for (const [area, ids] of areas) {
      const own = results.filter(({ check }) => ids.includes(check));
      const count = (...which: string[]) => own.filter(({ status }) => which.includes(status)).length;
      console.log(`${area.padEnd(6)}${String(ids.filter((id) => own.some(({ check }) => check === id)).length).padStart(3)} of ${String(ids.length).padEnd(3)} looked at, ${count('PASS')} pass, ${count(...OPEN)} open`);
    }
    const looked = new Set(results.map(({ check }) => check)).size;
    console.log(`\n${looked} of ${checks.size} checks looked at`);
    const danger = results.filter(({ status, severity }) => OPEN.includes(status) && severity === 'P0');
    if (danger.length) console.log(`\nOpen and dangerous:\n${danger.map(line).join('\n')}`);
  }
  for (const error of errors) console.error(`✖ ${error}`);
  process.exit(errors.length ? 1 : 0);
}
