// bun run gate [base] [--all]: what must pass before a push reaches main.
// 1. The repo check. 2. The CI of every template the push touches: light ones side by side, then the ones that
// measure speed, each alone. A push that touches no template runs only the repo check.
import { affected, changed, run, templates } from './lib.ts';

const all = process.argv.includes('--all');
const base = process.argv.slice(2).find((a) => !a.startsWith('-'));
const todo = all ? templates : affected(changed(base ?? 'origin/main'));

const start = performance.now();
if (!(await run('repo check', 'bun scripts/check.ts'))) process.exit(1);
console.log(todo.length ? `templates to test: ${todo.map((t) => t.id).join(', ')}` : 'no template changed');

const ci = (t: (typeof todo)[number]) => run(`${t.id} ci`, t.ci, `templates/${t.id}`);
const light = await Promise.all(todo.filter((t) => !t.alone).map(ci));
let ok = light.every(Boolean);
for (const t of todo.filter((t) => t.alone)) ok = (await ci(t)) && ok;

console.log(`${ok ? '✔' : '✖'} gate  ${((performance.now() - start) / 1000).toFixed(1)}s`);
process.exit(ok ? 0 : 1);
