// pnpm verify: the release gate. check, one build, test:site on that exact build, then the fixture suite.
// Nonzero on any release blocker. CI runs the same sequence and deploys the dist/ it tested.
import { runSteps } from './lib/run.ts';

const ok = await runSteps('pnpm verify', [
  { name: 'check (release mode)', cmd: 'node scripts/check.ts --release' },
  { name: 'build', cmd: 'node scripts/tokens.ts && fluid generate && astro build' },
  { name: 'test:site', cmd: 'node scripts/test-site.ts' },
  { name: 'fixtures', cmd: 'node scripts/fixtures.ts' },
], { stopOnFail: true });
process.exit(ok ? 0 : 1);
