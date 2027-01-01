// bun run gate [base] [--all] [--commit=<sha>]: what must pass before a push reaches main.
// With --commit it tests a clean copy of that commit in the temp folder, so work can go on while a push runs.
// 1. The repo check, and whether a package has a known hole. 2. The CI of every template the push touches: light ones a few at a time, then the ones that
// need the whole machine, each alone. A push that changes how projects are
// made tests new ones. One that touches neither runs only the repo check.
import { cpSync, existsSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { racesIn } from './races.ts';
import { affected, changed, manifestAt, remade, root, run, takesBlocks, templates } from './lib.ts';

const all = process.argv.includes('--all');
const base = process.argv.slice(2).find((a) => !a.startsWith('-'));
const commit = process.argv.find((a) => a.startsWith('--commit='))?.slice(9);
const files = changed(base ?? 'origin/main', commit);
const todo = all ? templates : affected(files);
// Their own files are as they were, so of these only the new project is tested.
const made = all ? [] : remade(files, manifestAt(base ?? 'origin/main')).filter((t) => !todo.includes(t));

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

if (!(await run('repo check', 'bun scripts/check.ts && bun test scripts', at))) process.exit(1);
if (!(await run('known holes in packages', 'bun scripts/advisories.ts', at))) process.exit(1);
console.log(todo.length ? `templates to test: ${todo.map((t) => t.id).join(', ')}` : 'no template changed');
if (made.length) console.log(`new projects to test: ${made.map((t) => t.id).join(', ')}`);

// Packages come from the working copy when it has the same lockfile, as copy-on-write clones. Otherwise from the lockfile.
async function packages(t: (typeof todo)[number]): Promise<boolean> {
  const to = join(at, 'templates', t.id), from = join(root, 'templates', t.id);
  if (existsSync(join(to, 'node_modules'))) return true;
  const lock = existsSync(join(to, 'pnpm-lock.yaml')) ? 'pnpm-lock.yaml' : 'bun.lock';
  const same = existsSync(join(from, 'node_modules')) && existsSync(join(from, lock)) && readFileSync(join(from, lock)).equals(readFileSync(join(to, lock)));
  if (same && Bun.spawnSync(['cp', '-cR', join(from, 'node_modules'), join(to, 'node_modules')]).exitCode === 0) return true;
  return run(`${t.id} setup`, t.setup, to);
}
if (!(await Promise.all([...todo, ...made].map(packages))).every(Boolean)) process.exit(1);
if (todo.length && !(await run('licenses', `bun scripts/licenses.ts ${todo.map((t) => t.id).join(' ')}`, at))) process.exit(1);

/** The copies are deleted, so the pictures and traces of a failed browser test move out first. */
const failures = join(tmpdir(), 'gate-failed');
rmSync(failures, { recursive: true, force: true });
function keep(name: string, from: string): false {
  if (existsSync(join(from, 'test-results'))) {
    cpSync(join(from, 'test-results'), join(failures, name), { recursive: true });
    console.log(`  what the browser saw: ${join(failures, name)}`);
  }
  return false;
}

/** A project made with --blank has to pass everything too, in a real browser, and so does one in English only, which has
 * the same pages: a desktop is enough for that one. Each gets ports of its own. */
async function blank(t: (typeof todo)[number], flag: '--blank' | '--english' = '--blank'): Promise<boolean> {
  if (!t.demo) return true;
  const name = `${flag.slice(2)}-${t.id}`;
  const to = join(tmpdir(), `${name}-${process.pid}`);
  const { config } = JSON.parse(readFileSync(join(at, 'templates', t.id, 'package.json'), 'utf8')) as { config?: { port?: number } };
  const port = `PORT=${(config?.port ?? 4400) + (flag === '--blank' ? 1000 : 1200)}`;
  // The heavy template measures speed, which nothing may run beside.
  const test = t.alone ? `${t.check} && pnpm build` : flag === '--blank' ? `${port} ${t.ci}` : `${t.check} && bun run build && ${port} bun run budget && ${port} bun run e2e --project=desktop`;
  // The blocks promise that they work in a new project, so all of them are put into one, pages, browser tests, races and a
  // backup too. The races of the template itself are in there as well.
  const blocks = flag === '--blank' && takesBlocks(t) ? ` && bun ${join(at, 'scripts/all-blocks.ts')} . && bun ${join(at, 'scripts/broken.ts')} . && bun ${join(at, 'scripts/plans.ts')} . && ${port} ${t.ci} && bun ${join(at, 'scripts/races.ts')} . && bun ${join(at, 'scripts/restores.ts')} . && bun ${join(at, 'scripts/updates.ts')} --blocks .` : '';
  try {
    return (await run(`${t.id} ${flag}`, `bun scripts/new.ts ${t.id} ${to} ${flag} && cp -cR templates/${t.id}/node_modules ${to}/ && cd ${to} && ${test}${blocks}`, at)) || keep(name, to);
  } finally {
    rmSync(to, { recursive: true, force: true });
  }
}

const ci = async (t: (typeof todo)[number]) => (await run(`${t.id} ci`, `${t.ci}${!takesBlocks(t) && racesIn(join(at, 'templates', t.id)).length ? ` && bun ${join(at, 'scripts/plans.ts')} . && bun ${join(at, 'scripts/races.ts')} . && bun ${join(at, 'scripts/restores.ts')} .` : ''}`, join(at, 'templates', t.id))) || keep(t.id, join(at, 'templates', t.id));

/** Runs the jobs a few at a time. Each one starts browsers or a build that use several cores, and with all of them at
 * once correct pages miss their time limits. */
async function few(jobs: (() => Promise<boolean>)[], atOnce = Math.max(1, Math.floor(availableParallelism() / 4))): Promise<boolean[]> {
  const results: boolean[] = [];
  const next = async () => { for (let job = jobs.shift(); job; job = jobs.shift()) results.push(await job()); };
  await Promise.all(Array.from({ length: atOnce }, next));
  return results;
}
const quiet = (t: (typeof todo)[number]) => t.alone || t.everyCore;
const side = todo.filter((t) => !quiet(t));
// The last templates are the longest, so they go first and nothing long is left for the end.
const light = await few([...side.map((t) => () => ci(t)).reverse(), ...[...todo, ...made].map((t) => () => blank(t)).reverse(), ...side.filter((t) => t.stone > 0).map((t) => () => blank(t, '--english')).reverse()]);
let ok = light.every(Boolean);
for (const t of todo.filter(quiet)) ok = (await ci(t)) && ok;

// A database of the last release gets today's migrations.
const withData = (files.includes('scripts/updates.ts') ? templates : todo).filter((t) => existsSync(join(at, 'templates', t.id, 'drizzle')));
if (withData.length) ok = (await run('update from the last release', `bun scripts/updates.ts ${withData.map((t) => `templates/${t.id}`).join(' ')}`, at)) && ok;

// The index shows names and figures of the templates, so it is tested when any of them changes too.
if (all || files.some((f) => /^(site\/|templates\.json|bench\/.*results\.json)/.test(f)))
  ok = (await run('site', 'bun install --frozen-lockfile && bun run ci', join(at, 'site'))) && ok;

console.log(`${ok ? '✔' : '✖'} gate  ${((performance.now() - start) / 1000).toFixed(1)}s`);
process.exit(ok ? 0 : 1);
