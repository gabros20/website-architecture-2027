// bun test scripts: a project made with --blank starts with its logins and an empty page, and nothing of the example.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from './lib.ts';

const made = mkdtempSync(join(tmpdir(), 'blank-test-'));
afterAll(() => rmSync(made, { recursive: true, force: true }));

for (const id of ['4-react-spa', '5-tanstack-start-fullstack', '5-nextjs-fullstack'])
  test(`${id} --blank has no trace of the print studio`, async () => {
    const to = join(made, id);
    expect(Bun.spawnSync([process.execPath, 'scripts/new.ts', id, to, '--blank'], { cwd: root }).exitCode).toBe(0);
    const traces: string[] = [];
    for (const file of new Bun.Glob('**/*').scanSync({ cwd: to, dot: true })) {
      if (/^(\.git|\.agents|deploy)\/|\.(webp|png|lock)$|^(DESIGN|README|template)\./.test(file)) continue;
      const text = await Bun.file(join(to, file)).text();
      for (const [i, line] of text.split('\n').entries())
        if (/machine|\breserv|tools\b|booked|studio|example -->|\/\/ example|foglal|\bgép|race\.|\bloans?\b|\blend|kölcsön|nyomda/i.test(line)) traces.push(`${file}:${i + 1} ${line.trim().slice(0, 90)}`);
    }
    expect(traces).toEqual([]);
  });
