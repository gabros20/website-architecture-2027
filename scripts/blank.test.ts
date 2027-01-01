// bun test scripts: a project made with --blank is yours from the start. It has its own name, pages without a trace of the
// example, no picture of ours, and the logins or languages it needs.
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { address } from '../shared/scripts/address.ts';
import { root, templates } from './lib.ts';

const made = mkdtempSync(join(tmpdir(), 'blank-test-'));
afterAll(() => rmSync(made, { recursive: true, force: true }));
const start = (id: string, to: string, ...more: string[]) =>
  expect(Bun.spawnSync([process.execPath, 'scripts/new.ts', id, to, ...more], { cwd: root }).exitCode).toBe(0);
const files = (to: string) => new Bun.Glob('**/*').scanSync({ cwd: to, dot: true });

// One that is still being built has no demo, and so no blank version either.
const finished = templates.filter((t) => t.status === 'ready' && !t.alone && t.stone > 0);
// Words of the demos. Another subject needs words of its own here.
const marks = String.raw`example -->|(//|/\*) example|(?<!LM )studio|nyomda|\breserv`;
const PRINT = new RegExp(String.raw`${marks}|machine|tools\b|booked|toolshed|foglal|\bgép|race\.(?:spec|server)|\bloans?\b|\blend|kölcsön|booklet|\bfold\b|füzet|hajtogat|planner|features/plan|tervez`, 'i');
// Tools, machines and recordings are everyday words where agents work.
const AI = new RegExp(String.raw`${marks}|planner|csúszka|\bplug\b|konnektor|recording\.json`, 'i');
const wordsOf = (id: string) => (/-ai-|-agent-/.test(id) ? AI : PRINT);

for (const { id } of finished)
  describe(id, () => {
    const to = join(made, id, 'My Shop');
    test('--blank has no trace of the print studio', async () => {
      start(id, to, '--blank');
      const traces: string[] = [];
      for (const file of files(to)) {
        if (/^(\.git|\.agents|deploy)\/|\.(webp|png|lock|docx)$|^(DESIGN|README|template)\./.test(file)) continue;
        for (const [i, line] of (await Bun.file(join(to, file)).text()).split('\n').entries())
          if (wordsOf(id).test(line)) traces.push(`${file}:${i + 1} ${line.trim().slice(0, 90)}`);
      }
      expect(traces).toEqual([]);
    });

    test('it has the name of its folder, everywhere', async () => {
      const { name } = await Bun.file(join(root, 'templates', id, 'package.json')).json();
      const named: string[] = [];
      for (const file of files(to))
        if (!/^\.git\/|\.(webp|png)$|^template\./.test(file) && (await Bun.file(join(to, file)).text()).includes(`"${name}"`)) named.push(file);
      expect(named).toEqual([]);
      expect((await Bun.file(join(to, 'package.json')).json()).name).toBe('my-shop');
      expect(await Bun.file(join(to, 'bun.lock')).text()).toContain('"name": "my-shop"');
    });

    test('it tests itself before a push, on this computer and never on GitHub', () => {
      expect(existsSync(join(to, '.github/workflows'))).toBe(false);
      expect(statSync(join(to, '.githooks/pre-push')).mode & 0o111).toBeGreaterThan(0);
      Bun.spawnSync(['bun', 'run', 'prepare'], { cwd: to });
      expect(Bun.spawnSync(['git', 'config', 'core.hooksPath'], { cwd: to }).stdout.toString().trim()).toBe('.githooks');
    });

    test('a shared link does not show our picture', async () => {
      for (const file of ['share.png', 'share.hu.png']) {
        const [ours, theirs] = [join(root, 'templates', id, 'public', file), join(to, 'public', file)].map((f) => Bun.file(f));
        if (await ours!.exists()) expect(Bun.hash(await theirs!.bytes())).not.toBe(Bun.hash(await ours!.bytes()));
      }
      const [ours, theirs] = await Promise.all([join(root, 'templates', id), to].map((dir) => Bun.file(join(dir, 'package.json')).json()));
      if (ours.config.share) expect(theirs.config.share).not.toEqual(ours.config.share);
    });
  });

test('a project is called after its folder, also with accents, and on a server it stays apart from others', async () => {
  const to = join(made, 'names', 'Kávé & Műhely');
  start('5-tanstack-start-fullstack', to, '--blank');
  const { name, config } = await Bun.file(join(to, 'package.json')).json();
  expect([name, config.share.brand]).toEqual(['kave-muhely', 'Kávé műhely']);
  expect((await Bun.file(join(to, 'deploy/compose.yml')).text()).match(/^name: .*$/gm)).toEqual(['name: kave-muhely']);
});

test('a flag that does not exist makes no project', () => {
  const to = join(made, 'names', 'typo');
  const { exitCode, stderr } = Bun.spawnSync([process.execPath, 'scripts/new.ts', '4-react-spa', to, '--blnak'], { cwd: root });
  expect([exitCode, stderr.toString().includes('--blnak'), existsSync(to)]).toEqual([1, true, false]);
});

test('a link in the README of a new project leads somewhere', async () => {
  for (const { id } of templates) {
    const to = join(made, 'links', id);
    start(id, to);
    const text = (await Bun.file(join(to, 'README.md')).text()).replace(/```[\s\S]*?```/g, '');
    for (const [, link] of text.matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)) expect([id, link, existsSync(join(to, link!))]).toEqual([id, link, true]);
  }
}, 30_000);

// Files can be Hungarian although the pages are not, so the search in them keeps that language.
const SEARCH = /to_tsvector/;
const hungarian = /\bhu\b|magyar|hungarian|[áéíóöőúüű]/i;
for (const { id } of finished)
  test(`${id} --english has no trace of a second language, and no unfinished lines`, async () => {
    const to = join(made, `${id}-english`);
    start(id, to, '--english');
    const traces: string[] = [];
    for (const file of files(to)) {
      if (/^(\.git|\.agents|deploy)\/|\.(webp|png|lock|docx)$|^(DESIGN|README|template)\./.test(file)) continue;
      // This one has to know the other language, to leave its parts of a block out.
      if (file === 'scripts/blocks.ts') continue;
      if (/(^|\/)hu(\/|\.)|\.hu\./.test(file)) traces.push(file);
      const text = await Bun.file(join(to, file)).text();
      for (const [i, line] of text.split('\n').entries()) if ((hungarian.test(line) && !SEARCH.test(line)) || wordsOf(id).test(line)) traces.push(`${file}:${i + 1} ${line.trim().slice(0, 90)}`);
    }
    expect(traces).toEqual([]);
  });

describe('the public address of a site', () => {
  test('is the origin of SITE_URL', () => expect(address({ SITE_URL: 'https://shop.example/' })).toBe('https://shop.example'));
  test('can stand in .env, and a setting of the host wins', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'address-'));
    try {
      await Bun.write(join(folder, '.env'), 'SITE_URL="https://file.example"\n');
      expect(address({}, folder)).toBe('https://file.example');
      await Bun.write(join(folder, '.env.local'), 'SITE_URL=https://local.example\n');
      expect(address({}, folder)).toBe('https://local.example');
      expect(address({ SITE_URL: 'https://host.example' }, folder)).toBe('https://host.example');
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
  test('comes from Vercel when nobody set it', () => expect(address({ SITE_URL: '', VERCEL_PROJECT_PRODUCTION_URL: 'shop.example' })).toBe('https://shop.example'));
  test('stops the build when it is not an address', () => expect(() => address({ SITE_URL: 'shop.example' })).toThrow('SITE_URL'));
});
