// Runs a list of steps, prints each result, and keeps going so one run reports every failure.
// A list inside the list is a group: its steps do not depend on each other and run at the same time.
// Never group a step that measures speed.
import { spawn } from 'node:child_process';

export type Step = { name: string; cmd: string; env?: Record<string, string> };
type Result = { name: string; ok: boolean; ms: number };

/** Runs one command. A step in a group keeps its output until it is done, so outputs do not mix. */
async function runStep(step: Step, grouped: boolean): Promise<Result> {
  const t = Date.now();
  const title = `\n▶ ${step.name}  (${step.cmd})`;
  if (!grouped) console.log(title);
  let output = '';
  const code = await new Promise<number | null>((done) => {
    const child = spawn(step.cmd, { shell: true, stdio: grouped ? ['ignore', 'pipe', 'pipe'] : 'inherit', env: { ...process.env, ...step.env } });
    child.stdout?.on('data', (d) => (output += d));
    child.stderr?.on('data', (d) => (output += d));
    child.on('error', () => done(1));
    child.on('close', done);
  });
  if (grouped) console.log(`${title}\n${output.trimEnd()}`);
  return { name: step.name, ok: code === 0, ms: Date.now() - t };
}

/** Calls `work` for every item, at most `limit` at a time. */
export async function pool<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}

export async function runSteps(title: string, steps: Array<Step | Step[]>, opts: { stopOnFail?: boolean } = {}): Promise<boolean> {
  const start = Date.now();
  const results: Result[] = [];
  for (const entry of steps) {
    const group = Array.isArray(entry) ? entry : [entry];
    await pool(group, 4, async (step) => { results.push(await runStep(step, group.length > 1)); });
    if (opts.stopOnFail && results.some((r) => !r.ok)) break;
  }
  console.log(`\n${title}`);
  for (const r of results) console.log(`  ${r.ok ? '✔' : '✖'} ${r.name.padEnd(22)} ${(r.ms / 1000).toFixed(1)}s`);
  const skipped = steps.flat().map((s) => s.name).slice(results.length);
  if (skipped.length) console.log(`  – skipped after failure: ${skipped.join(', ')}`);
  const ok = results.every((r) => r.ok) && !skipped.length;
  console.log(`${ok ? '✔' : '✖'} ${title} ${ok ? 'passed' : 'failed'} in ${((Date.now() - start) / 1000).toFixed(1)}s`);
  return ok;
}
