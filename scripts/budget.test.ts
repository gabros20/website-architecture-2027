// bun test scripts: the weight limits of a template also see what a screen loads after the first page.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from './lib.ts';

const site = mkdtempSync(join(tmpdir(), 'budget-test-'));
afterAll(() => rmSync(site, { recursive: true, force: true }));
/** Text that does not get smaller when compressed. */
const heavy = (kb: number) => `export default ${JSON.stringify(Buffer.from(crypto.getRandomValues(new Uint8Array(kb * 768))).toString('base64'))}`;

async function weigh(limits: Record<string, number>, apart?: Record<string, number>) {
  await Bun.write(join(site, 'scripts/budget.ts'), Bun.file(join(root, 'shared/scripts/budget.ts')));
  await Bun.write(join(site, 'package.json'), JSON.stringify({ config: { budget: { dist: 'dist', limits: { html: 1, css: 1, js: 5, ...limits }, apart } } }));
  await Bun.write(join(site, 'dist/index.html'), '<script type="module" src="/main.js"></script>');
  await Bun.write(join(site, 'dist/main.js'), 'import "./shared.js"; const open = () => import("./screen.js"); open();');
  await Bun.write(join(site, 'dist/shared.js'), heavy(3));
  await Bun.write(join(site, 'dist/screen.js'), 'import "./shared.js"; import chart from "./chart.js"; export default chart;');
  await Bun.write(join(site, 'dist/chart.js'), heavy(30));
  const run = Bun.spawnSync([process.execPath, 'scripts/budget.ts'], { cwd: site });
  return { ok: run.exitCode === 0, said: `${run.stdout}${run.stderr}` };
}

test('a heavy library on a screen that loads later is over the limit', async () => {
  const { ok, said } = await weigh({ later: 20 });
  expect(said).toMatch(/screen\.js.*later 2\d\.\d KB, limit 20 KB/);
  expect(ok).toBe(false);
});
test('files the first page already has do not count twice', async () => {
  const { ok, said } = await weigh({ later: 26 });
  expect(said).toContain('later 2');
  expect(ok).toBe(true);
});
test('a file with a limit of its own keeps it, and the others keep theirs', async () => {
  expect((await weigh({ later: 20 }, { screen: 26 })).ok).toBe(true);
  expect((await weigh({ later: 20 }, { screen: 10 })).said).toMatch(/screen\.js.*later 2\d\.\d KB, limit 10 KB/);
  expect((await weigh({ later: 20 }, { other: 26 })).ok).toBe(false);
});
test('without a limit for later files only the first page counts', async () => expect((await weigh({})).ok).toBe(true));
