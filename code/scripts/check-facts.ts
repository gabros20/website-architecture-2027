// pnpm check-facts [--built]: the numbers the site prints are the numbers the repository has.
//   default  every fact's source and every ledger ref exists, every fact a section names exists, units agree
//            (no build needed; part of pnpm check)
//   --built  also compares every fact that has a `check` with what the build measured: .astro/budget-report.json
//            (run pnpm budget first), src/lab/benchmarks/3d-scroll.json and the counts. A stale number fails.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadContent } from '../lib/content.ts';
import { checkFacts, checkFactsMeasured } from '../lib/facts.ts';
import { printIssues } from './lib/report.ts';

const built = process.argv.includes('--built');
const root = process.cwd();
const { content, issues } = loadContent(root);
if (content) {
  issues.push(...checkFacts(content));
  if (built) {
    const reportFile = join(root, '.astro/budget-report.json');
    if (!existsSync(reportFile)) {
      issues.push({ level: 'error', file: '.astro/budget-report.json', message: 'missing: run pnpm build and pnpm budget first' });
    } else {
      const benchFile = join(root, 'src/lab/benchmarks/3d-scroll.json');
      const bench = existsSync(benchFile) ? JSON.parse(readFileSync(benchFile, 'utf8')) : undefined;
      issues.push(...checkFactsMeasured(content, JSON.parse(readFileSync(reportFile, 'utf8')), bench));
    }
  }
}
const { errors } = printIssues(`facts${built ? ' (measured)' : ''}`, issues);
process.exit(errors ? 1 : 0);
