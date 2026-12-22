// pnpm check: everything that needs no build. Fast enough for pre-commit; CI runs it first.
import { runSteps } from './lib/run.ts';

const release = process.argv.includes('--release') ? ' --release' : '';
const ok = await runSteps('pnpm check', [[
  { name: 'tokens', cmd: 'node scripts/tokens.ts --check' },
  { name: 'fluid sizes', cmd: 'fluid check' },
  { name: 'hosting configs', cmd: 'node scripts/hosting.ts --check' },
  { name: 'content lint', cmd: 'node scripts/lint-content.ts' },
  { name: 'content', cmd: `node scripts/check-content.ts${release}` },
  { name: 'facts', cmd: 'node scripts/check-facts.ts' },
  { name: 'eslint', cmd: 'eslint .' },
  { name: 'stylelint', cmd: 'stylelint "**/*.{css,astro}"' },
  { name: 'guard', cmd: 'node scripts/guard.ts' },
  { name: 'types (astro check)', cmd: 'astro check --minimumSeverity warning' },
  { name: 'unit tests', cmd: 'node --test "tests/unit/**/*.test.ts"' },
]]);
process.exit(ok ? 0 : 1);
