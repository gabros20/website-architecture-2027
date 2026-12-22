// Runs a list of steps, prints each result, and keeps going so one run reports every failure.
import { spawnSync } from 'node:child_process';

export type Step = { name: string; cmd: string; env?: Record<string, string> };

export function runSteps(title: string, steps: Step[], opts: { stopOnFail?: boolean } = {}): boolean {
  const results: Array<{ name: string; ok: boolean; ms: number }> = [];
  for (const step of steps) {
    const t = Date.now();
    console.log(`\n▶ ${step.name}  (${step.cmd})`);
    const r = spawnSync(step.cmd, { shell: true, stdio: 'inherit', env: { ...process.env, ...step.env } });
    results.push({ name: step.name, ok: r.status === 0, ms: Date.now() - t });
    if (r.status !== 0 && opts.stopOnFail) break;
  }
  console.log(`\n${title}`);
  for (const r of results) console.log(`  ${r.ok ? '✔' : '✖'} ${r.name.padEnd(22)} ${(r.ms / 1000).toFixed(1)}s`);
  const skipped = steps.slice(results.length).map((s) => s.name);
  if (skipped.length) console.log(`  – skipped after failure: ${skipped.join(', ')}`);
  const ok = results.every((r) => r.ok) && !skipped.length;
  console.log(ok ? `✔ ${title} passed` : `✖ ${title} failed`);
  return ok;
}
