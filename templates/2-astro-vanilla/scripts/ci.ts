// pnpm ci:local: the whole pipeline, on this machine. There is no hosted CI: the pre-push hook
// (.githooks/pre-push) runs this before anything reaches main, and the host deploys what was pushed.
//   1. pnpm verify: check --release → one build → test:site on that build → the fixture suite
//   2. the same build in Firefox and WebKit (focal crops, CSS fallbacks, canvas)
//   3. Lighthouse CI on that build, served with the hosting policy (compression and headers like a CDN)
//   4. a hash manifest of the tested dist/ in .astro/dist-manifest.txt
// Stops at the first failing stage. Lighthouse needs Chrome: CHROME_PATH, an installed Chrome, or Playwright's.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { chromium } from '@playwright/test';
import { runSteps } from './lib/run.ts';

const root = join(import.meta.dirname, '..');
const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = process.env.CHROME_PATH ?? (existsSync(MAC_CHROME) ? MAC_CHROME : chromium.executablePath());

// Three runs per page settle a pass: the medians sit far under the limits. A failure is measured again with the five
// runs of lighthouserc.json, once the machine is calmer, and that result counts.
const LIGHTHOUSE = 'pnpm dlx @lhci/cli@0.18.0 autorun';
const ok = await runSteps('pnpm ci:local', [
  { name: 'verify', cmd: 'node scripts/verify.ts' },
  { name: 'firefox + webkit', cmd: 'pnpm exec playwright test --project=firefox-site --project=firefox-kit --project=webkit-site --project=webkit-kit' },
  { name: 'lighthouse', cmd: `${LIGHTHOUSE} --collect.numberOfRuns=3 || { node scripts/calm.ts; ${LIGHTHOUSE}; }`, env: { CHROME_PATH: chrome } },
], { stopOnFail: true });

if (ok) {
  const dist = join(root, 'dist');
  const lines: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) walk(abs);
      else lines.push(`${createHash('sha256').update(readFileSync(abs)).digest('hex')}  ${relative(dist, abs)}`);
    }
  };
  walk(dist);
  mkdirSync(join(root, '.astro'), { recursive: true });
  writeFileSync(join(root, '.astro/dist-manifest.txt'), `${lines.join('\n')}\n`);
  console.log(`✔ manifest of the tested build: .astro/dist-manifest.txt (${lines.length} files)`);
}
process.exit(ok ? 0 : 1);
