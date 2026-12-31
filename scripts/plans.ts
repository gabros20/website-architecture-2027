// bun scripts/plans.ts <project>: which queries can only be answered by reading a whole table. Every unit test runs with
// a Postgres that avoids such reads wherever an index allows it, and explains each query. What still reads everything
// has no index that fits, and gets slower with every row. No data is needed for this, and no file is changed.
import { readFileSync } from 'node:fs';
import { appendFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

interface Plan { 'Node Type': string; 'Relation Name'?: string; Filter?: string; 'Index Cond'?: string; Plans?: Plan[] }
/** Reads of a whole table for some of its rows: the table and the condition. */
export function whole(plan: Plan): { table: string; filter: string }[] {
  const own = plan['Node Type'] === 'Seq Scan' && plan.Filter ? [{ table: plan['Relation Name']!, filter: plan.Filter }] : [];
  return [...own, ...(plan.Plans ?? []).flatMap(whole)];
}

/** The condition without its values, so that the same question counts once. */
export const shape = (filter: string) => filter.replace(/'(?:[^']|'')*'/g, '?').replace(/\b\d+(\.\d+)?\b/g, '?').replace(/::[a-z_]+(?: with(?:out)? time zone)?(?:\(\?\))?(?:\[\])?/g, '');

if (process.env.PLANS) {
  const { PGlite } = (await import(join(process.cwd(), 'node_modules/@electric-sql/pglite/dist/index.js'))) as { PGlite: { prototype: Record<string, (...all: unknown[]) => unknown> } };
  const said: string[] = [];
  const onNotice = ({ message }: { message?: string }) => void (message?.includes('plan:') && said.push(message));
  for (const name of ['execProtocol', 'execProtocolStream']) {
    const before = PGlite.prototype[name]!;
    PGlite.prototype[name] = function (this: unknown, message: unknown, options: object = {}) { return before.call(this, message, { ...options, onNotice }); };
  }
  const { afterAll } = await import('bun:test');
  afterAll(() => appendFile(process.env.PLANS!, said.map((one) => `${JSON.stringify(one)}\n`).join('')));
  Bun.plugin({ name: 'plans', setup: (build) => void build.onLoad({ filter: /\/pglite\.server\.ts$/ }, ({ path }) => {
    const text = readFileSync(path, 'utf8')
      .replace(/^import \{ PGlite \}.*$/m, '$&\nimport { auto_explain } from "@electric-sql/pglite/contrib/auto_explain";')
      .replace('where === "memory" ? new PGlite() :', 'where === "memory" ? new PGlite({ extensions: { auto_explain } }) :')
      .replace('extensions: { vector }', 'extensions: { vector, auto_explain }')
      .replace(/^ {2}await migrate\(.*$/m, `$&\n  for (const one of ["load 'auto_explain'", "set auto_explain.log_min_duration = 0", "set auto_explain.log_format = 'json'", "set auto_explain.log_nested_statements = on", "set client_min_messages = 'log'", "set enable_seqscan = off"]) await db.execute(one);`);
    return { contents: text, loader: 'ts' };
  }) });
} else if (import.meta.main) {
  const project = resolve(process.argv[2]!);
  const folder = await mkdtemp(join(tmpdir(), 'plans-'));
  const file = join(folder, 'plans');
  await Bun.write(file, '');
  const isNext = readFileSync(join(project, 'package.json'), 'utf8').includes('--conditions react-server');
  const run = Bun.spawn(['bun', 'test', '--preload', import.meta.path, ...(isNext ? ['--conditions', 'react-server'] : []), '--timeout', '60000', ...(process.argv.slice(3).filter((one) => !one.startsWith('--'))), ...(process.argv.slice(3).some((one) => !one.startsWith('--')) ? [] : ['src'])], { cwd: project, env: { ...process.env, PLANS: file }, stdout: 'pipe', stderr: 'pipe' });
  const [text] = await Promise.all([new Response(run.stderr).text(), new Response(run.stdout).text()]);
  const code = await run.exited;
  const lines = (await Bun.file(file).text()).split('\n').filter(Boolean);
  await rm(folder, { recursive: true });
  const found = new Map<string, { times: number; query: string }>();
  for (const line of lines) {
    const json = (JSON.parse(line) as string).replace(/^[\s\S]*?plan:\s*/, '');
    const { 'Query Text': query, Plan: plan } = JSON.parse(json) as { 'Query Text': string; Plan: Plan };
    for (const { table, filter } of whole(plan)) {
      const key = `${table}: ${shape(filter)}`;
      found.set(key, { times: (found.get(key)?.times ?? 0) + 1, query });
    }
  }
  for (const [key, { times, query }] of [...found].toSorted()) console.log(`  ${key}  (${times}×)${process.argv.includes('--why') ? `\n      ${query.slice(0, 300)}` : ''}`);
  console.log(`${code ? '✖ the tests failed\n' + text.split('\n').filter((l) => l.startsWith('(fail)')).slice(0, 5).join('\n') : '✔'} plans: ${lines.length} queries, ${found.size} ways to read a whole table`);
}
