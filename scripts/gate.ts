// bun run gate [base] [--all] [--commit=<sha>]: what must pass before a push reaches main.
// With --commit it tests a clean copy of that commit in the temp folder, so work can go on while a push runs.
// 1. The repo check. 2. The CI of every template the push touches: light ones side by side, then the ones that
// measure speed, each alone. A push that touches no template runs only the repo check.
import { existsSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { affected, changed, root, run, templates } from './lib.ts';

const all = process.argv.includes('--all');
const base = process.argv.slice(2).find((a) => !a.startsWith('-'));
const commit = process.argv.find((a) => a.startsWith('--commit='))?.slice(9);
const todo = all ? templates : affected(changed(base ?? 'origin/main', commit));

const start = performance.now();
const copy = commit && join(tmpdir(), `gate-${commit.slice(0, 12)}-${process.pid}`);
const at = copy ?? root;
if (copy) {
  const made = Bun.spawnSync(['git', 'worktree', 'add', '--detach', '--quiet', copy, commit], { cwd: root, stderr: 'inherit' });
  if (made.exitCode !== 0) process.exit(1);
  const remove = () => Bun.spawnSync(['git', 'worktree', 'remove', '--force', copy], { cwd: root });
  process.on('exit', remove);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => process.exit(1));
  symlinkSync(join(root, 'node_modules'), join(copy, 'node_modules'));
  // The site tests reuse a server that is already open. Other ports keep them off the one you are working with.
  process.env.SITE_PORT ??= '4499';
  process.env.KIT_PORT ??= '4498';
}

if (!(await run('repo check', 'bun scripts/check.ts', at))) process.exit(1);
console.log(todo.length ? `templates to test: ${todo.map((t) => t.id).join(', ')}` : 'no template changed');

// Packages come from the working copy when it has the same lockfile, as copy-on-write clones. Otherwise from the lockfile.
async function packages(t: (typeof todo)[number]): Promise<boolean> {
  const to = join(at, 'templates', t.id), from = join(root, 'templates', t.id);
  if (existsSync(join(to, 'node_modules'))) return true;
  const lock = existsSync(join(to, 'pnpm-lock.yaml')) ? 'pnpm-lock.yaml' : 'bun.lock';
  const same = existsSync(join(from, 'node_modules')) && existsSync(join(from, lock)) && readFileSync(join(from, lock)).equals(readFileSync(join(to, lock)));
  if (same && Bun.spawnSync(['cp', '-cR', join(from, 'node_modules'), join(to, 'node_modules')]).exitCode === 0) return true;
  return run(`${t.id} setup`, t.setup, to);
}
if (!(await Promise.all(todo.map(packages))).every(Boolean)) process.exit(1);

/** A project made with --blank has to pass its check and build too. No servers, so nothing fights over a port. */
async function blank(t: (typeof todo)[number]): Promise<boolean> {
  if (!t.demo) return true;
  const to = join(tmpdir(), `blank-${t.id}-${process.pid}`);
  const build = readFileSync(join(at, 'templates', t.id, 'package.json'), 'utf8').includes('"build":') ? ' && bun run build' : '';
  try {
    return await run(`${t.id} --blank`, `bun scripts/new.ts ${t.id} ${to} --blank && cp -cR templates/${t.id}/node_modules ${to}/ && cd ${to} && bun run check${build}`, at);
  } finally {
    rmSync(to, { recursive: true, force: true });
  }
}

const ci = (t: (typeof todo)[number]) => run(`${t.id} ci`, t.ci, join(at, 'templates', t.id));
const light = await Promise.all(todo.flatMap((t) => (t.alone ? [blank(t)] : [ci(t), blank(t)])));
let ok = light.every(Boolean);
for (const t of todo.filter((t) => t.alone)) ok = (await ci(t)) && ok;

// The index shows names and figures of the templates, so it is tested when any of them changes too.
if (all || changed(base ?? 'origin/main', commit).some((f) => /^(site\/|templates\.json|bench\/.*results\.json)/.test(f)))
  ok = (await run('site', 'bun install --frozen-lockfile && bun run ci', join(at, 'site'))) && ok;

console.log(`${ok ? '✔' : '✖'} gate  ${((performance.now() - start) / 1000).toFixed(1)}s`);
process.exit(ok ? 0 : 1);
