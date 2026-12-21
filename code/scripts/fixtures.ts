// pnpm test:fixtures [name…]: proves every check fails on broken input (spec section 14).
// Each case in tests/fixtures/cases.ts runs on its own copy of the project in .fixtures-tmp/<name>/.
import { cpSync, mkdirSync, rmSync, symlinkSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { cases } from '../tests/fixtures/cases.ts';

const root = process.cwd();
const tmp = join(root, '.fixtures-tmp');
const SKIP = new Set(['node_modules', 'dist', '.astro', '.fixtures-tmp', 'test-results', 'playwright-report', '.git', '.lighthouseci', '.vercel']);
const only = process.argv.slice(2);
const selected = only.length ? cases.filter((c) => only.includes(c.name)) : cases;
if (!selected.length) { console.error(`no fixture named ${only.join(', ')}`); process.exit(1); }

let failed = 0;
for (const c of selected) {
  const dir = join(tmp, c.name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(root)) if (!SKIP.has(name)) cpSync(join(root, name), join(dir, name), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  const t = Date.now();
  let ok = false;
  let detail = '';
  try {
    c.apply(dir);
    const bin = resolve(root, 'node_modules/.bin');
    const r = spawnSync(c.cmd, { cwd: dir, shell: true, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FORCE_COLOR: '0', NO_COLOR: '1', ...c.env }, maxBuffer: 64 * 1024 * 1024 });
    // eslint-disable-next-line no-control-regex -- strips terminal colour codes
    const out = `${r.stdout}\n${r.stderr}`.replace(/\u001b\[[0-9;]*m/g, '');
    const want = c.expect ?? 'fail';
    const exitOk = want === 'fail' ? r.status !== 0 : r.status === 0;
    const missing = (c.output ?? []).filter((re) => !re.test(out));
    ok = exitOk && !missing.length;
    if (!ok) {
      detail = `${exitOk ? '' : `expected the command to ${want}, exit code ${r.status}. `}${missing.length ? `output did not match: ${missing.join(', ')}` : ''}`;
      detail += `\n      last output:\n${out.trim().split('\n').slice(-12).map((l) => `        ${l}`).join('\n')}`;
    }
  } catch (e) {
    detail = `setup failed: ${(e as Error).message}`;
  }
  if (!ok) failed++;
  console.log(`${ok ? '✔' : '✖'} ${c.name.padEnd(32)} ${((Date.now() - t) / 1000).toFixed(1)}s  ${c.why}${ok ? '' : `\n      ${detail}`}`);
  if (ok && !process.env.KEEP_FIXTURES) rmSync(dir, { recursive: true, force: true });
}
if (!process.env.KEEP_FIXTURES && existsSync(tmp) && !failed) rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `✖ fixtures: ${failed} of ${selected.length} did not behave as expected` : `✔ fixtures: all ${selected.length} checks fail on broken input as they should`);
process.exit(failed ? 1 : 0);
