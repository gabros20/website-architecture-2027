// pnpm test:site: tests the built output in dist/ exactly as it will be deployed. Never builds.
import { existsSync } from 'node:fs';
import { runSteps } from './lib/run.ts';

if (!existsSync('dist/hu/index.html')) {
  console.error('✖ no build in dist/: run pnpm build first (test:site tests an existing build, it never builds)');
  process.exit(1);
}
const ok = await runSteps('pnpm test:site', [
  [
    { name: 'HTML validation', cmd: 'html-validate "dist/**/*.html"' },
    { name: 'output scan', cmd: 'node scripts/guard.ts --dist' },
    { name: 'budgets', cmd: 'node scripts/budget.ts' },
    { name: 'fonts', cmd: 'node scripts/fonts-check.ts' },
  ],
  // After the budgets: it compares the site's numbers with the report that step writes.
  { name: 'facts', cmd: 'node scripts/check-facts.ts --built' },
  { name: 'browser tests', cmd: 'playwright test --project=site --project=boundary' },
  { name: 'screenshots', cmd: 'playwright test --project=shots --update-snapshots=missing' },
]);
process.exit(ok ? 0 : 1);
