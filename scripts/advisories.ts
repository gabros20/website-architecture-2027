// bun run advisories: known holes in the packages of every template, with whether one matters here. A new one is named.
// From "high" on it also stops a push, until it is mended or has its reason below. It needs the network.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { root, templates } from './lib.ts';

const SVGO = 'svgo reads the drawings of the project itself, while it is built';
/** Known, and nobody from outside gets there. One line for each hole and not for its package: the next one can be worse. */
const REASONS: Record<string, string> = {
  'GHSA-4x64-245j-54h4': SVGO,
  'GHSA-2xp8-p559-r942': SVGO,
  'GHSA-9j36-46c5-8qff': SVGO,
  'GHSA-42h4-gpjh-8xhf': SVGO,
  'GHSA-qx47-vpjg-465w': SVGO,
  'GHSA-f3vc-4w2g-4762': SVGO,
  'GHSA-pvqx-4ghw-x6gp': SVGO,
  'GHSA-67qx-9g9r-35qr': SVGO,
  'GHSA-5pwf-qwq7-cwxj': SVGO,
  'GHSA-p9q2-3w37-w9wr': 'ESLint compares our own file names with our own patterns',
  'GHSA-69rp-mmxg-f33g': 'ESLint compares our own file names with our own patterns',
  'GHSA-67mh-4wv8-2f99': 'about the server of esbuild. drizzle-kit has an old one and only lets it read TypeScript',
  'GHSA-ph72-6qx5-m2gq': 'e2b looks for files with it to build an image. We only open sandboxes',
  'GHSA-w4g8-mp59-hhc3': 'e2b looks for files with it to build an image. We only open sandboxes',
};

export interface Hole { id: string; package: string; title: string; severity: string }

/** What `bun audit --json` or `pnpm audit --json` says. Throws when it is something else, such as an error. */
export function holesIn(said: string): Hole[] {
  const all = JSON.parse(said) as Record<string, unknown>;
  const list = 'advisories' in all
    ? Object.values(all.advisories as Record<string, { module_name: string; url: string; title: string; severity: string }>).map((one) => ({ ...one, name: one.module_name }))
    : Object.entries(all as Record<string, { url: string; title: string; severity: string }[]>).flatMap(([name, some]) => {
        if (!Array.isArray(some)) throw new Error(`Not a list of holes: ${name}`);
        return some.map((one) => ({ ...one, name }));
      });
  return list.map(({ name, url, title, severity }) => ({ id: /GHSA(-\w{4}){3}/.exec(url)?.[0] ?? url, package: name, title, severity }));
}

/** Those without a reason, and the reasons that nobody needs any more. */
export function judge(holes: Hole[], reasons: Record<string, string>) {
  const open = holes.filter(({ id }) => !Object.hasOwn(reasons, id));
  return {
    stops: open.filter(({ severity }) => severity === 'high' || severity === 'critical'),
    named: open.filter(({ severity }) => severity !== 'high' && severity !== 'critical'),
    gone: Object.keys(reasons).filter((id) => !holes.some((hole) => hole.id === id)),
  };
}

if (import.meta.main) {
  const found = await Promise.all(templates.map(async ({ id }) => {
    const cwd = join(root, 'templates', id);
    const cmd = existsSync(join(cwd, 'pnpm-lock.yaml')) ? ['pnpm', 'audit', '--json'] : existsSync(join(cwd, 'bun.lock')) ? [process.execPath, 'audit', '--json'] : null;
    if (!cmd) return [];
    const asked = Bun.spawn(cmd, { cwd, stdout: 'pipe', stderr: 'pipe' });
    const [said, error] = await Promise.all([new Response(asked.stdout).text(), new Response(asked.stderr).text()]);
    try {
      return holesIn(said).map((hole) => ({ ...hole, template: id }));
    } catch {
      console.error(`✖ ${id}: no answer about its packages\n${(error || said).slice(0, 400)}`);
      process.exit(1);
    }
  }));
  const { stops, named, gone } = judge(found.flat(), REASONS);
  const whose = (id: string) => [...new Set(found.flat().filter((hole) => hole.id === id).map(({ template }) => template))].join(', ');
  const tell = (list: Hole[], mark: string) => {
    for (const hole of new Map(list.map((one) => [one.id, one])).values()) console.log(`${mark} ${hole.severity}, ${hole.package}: ${hole.title}\n  ${hole.id} in ${whose(hole.id)}`);
  };
  tell(named, '·');
  tell(stops, '✖');
  if (gone.length) console.log(`· mended by now, take them out of scripts/advisories.ts: ${gone.join(', ')}`);
  if (stops.length) {
    console.error('\nTry `bun audit fix` in the template. When nobody from outside gets there, write down why in scripts/advisories.ts.');
    process.exit(1);
  }
  console.log(`✔ advisories: ${Object.keys(REASONS).length - gone.length} known with a reason, ${new Set(named.map(({ id }) => id)).size} new ones below "high"`);
}
