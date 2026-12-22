// pnpm test:fixtures [name…]: proves every check fails on broken input (spec section 14).
// Each case in tests/fixtures/cases.ts runs on its own copy of the project in .fixtures-tmp/<name>/, four at a time.
import { constants, cpSync, mkdirSync, rmSync, symlinkSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { exec } from 'node:child_process';
import { pool } from './lib/run.ts';
import { cases } from '../tests/fixtures/cases.ts';

const root = process.cwd();
const tmp = join(root, '.fixtures-tmp');
const SKIP = new Set(['node_modules', 'dist', '.astro', '.fixtures-tmp', 'test-results', 'playwright-report', '.git', '.lighthouseci', '.vercel']);
const only = process.argv.slice(2);
const selected = only.length ? cases.filter((c) => only.includes(c.name)) : cases;
if (!selected.length) { console.error(`no fixture named ${only.join(', ')}`); process.exit(1); }

const BIN = join(root, 'node_modules/.bin');
/** On APFS, Btrfs and XFS a clone takes no time and no space until a file changes. */
const copy = (from: string, to: string) => cpSync(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE });
const shell = (cmd: string, cwd: string, env: Record<string, string> = {}) =>
  new Promise<{ status: number; out: string }>((done) => {
    exec(cmd, { cwd, env: { ...process.env, PATH: `${BIN}:${process.env.PATH}`, FORCE_COLOR: '0', NO_COLOR: '1', ...env }, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => done({ status: error ? 1 : 0, out: `${stdout}\n${stderr}` }));
  });

let failed = 0;
// Builds first: they take the longest, so none is left running alone at the end.
const slowFirst = [...selected].sort((a, b) => Number(b.cmd.includes('astro build')) - Number(a.cmd.includes('astro build')));
await pool(slowFirst, 4, async (c) => {
  const dir = join(tmp, c.name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(root)) if (!SKIP.has(name)) copy(join(root, name), join(dir, name));
  // The packages are links. Astro's and Vite's caches are not: builds at the same time would write into each other's.
  mkdirSync(join(dir, 'node_modules'));
  for (const name of readdirSync(join(root, 'node_modules')))
    if (name === '.astro') copy(join(root, 'node_modules/.astro'), join(dir, 'node_modules/.astro'));
    else if (!name.startsWith('.vite')) symlinkSync(join(root, 'node_modules', name), join(dir, 'node_modules', name));
  const t = Date.now();
  let ok = false;
  let detail = '';
  try {
    c.apply(dir);
    const r = await shell(c.cmd, dir, c.env);
    // eslint-disable-next-line no-control-regex -- strips terminal colour codes
    const out = r.out.replace(/\u001b\[[0-9;]*m/g, '');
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
});
if (!process.env.KEEP_FIXTURES && existsSync(tmp) && !failed) rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `✖ fixtures: ${failed} of ${selected.length} did not behave as expected` : `✔ fixtures: all ${selected.length} checks fail on broken input as they should`);
process.exit(failed ? 1 : 0);
