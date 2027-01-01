// bun scripts/licenses.ts [template …]: what the installed packages allow. Whoever copies a template ships them too, so a
// license that asks for something back stops a push until it has its reason below. It reads node_modules and asks nobody.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { root, templates } from './lib.ts';

/** They ask for their text to stay beside the code, and MPL for changes to its own files. Nothing about the app around it. */
const FREE = new Set(['MIT', 'MIT-0', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'BlueOak-1.0.0', 'Unlicense', 'CC0-1.0', 'Zlib', 'Python-2.0', 'PSF-2.0', 'OFL-1.1', 'CC-BY-4.0', 'MPL-2.0']);
/** Looked at, by the beginning of the name. */
export const REASONS: Record<string, string> = {
  gsap: 'its own license without a price: fine on any site, also a paid one. Not in a tool that builds animations without code and competes with Webflow',
  '@img/sharp-libvips-': 'LGPL, a library of its own beside the code that anybody can replace. Changes to it would have to be published',
  duck: 'says "BSD" without a number. Its text is the one with two clauses',
};

export interface Package { name: string; license: string }

/** "(MIT OR GPL-3.0-or-later)" leaves a choice, "(MIT AND Zlib)" wants both. Both in one sentence is for a person to read. */
export function isFree(license: string): boolean {
  const said = license.replaceAll(/[()]/g, '').trim();
  const [or, and] = [said.split(' OR '), said.split(' AND ')];
  if (or.length > 1 && and.length > 1) return false;
  return or.length > 1 ? or.some((one) => FREE.has(one)) : and.every((one) => FREE.has(one));
}
export const unclear = (packages: Package[]) => packages.filter(({ name, license }) => !isFree(license) && !Object.keys(REASONS).some((start) => name.startsWith(start)));

/** Old packages have an object or a list there. */
export function licenseOf({ license, licenses }: { license?: unknown; licenses?: unknown }): string {
  const one = (said: unknown): string => (typeof said === 'string' ? said : ((said as { type?: string } | undefined)?.type ?? 'none'));
  const said = license ?? licenses;
  return Array.isArray(said) ? said.map(one).join(' OR ') : one(said);
}

export async function packagesIn(folder: string): Promise<Package[]> {
  const found = new Map<string, Package>();
  for await (const path of new Bun.Glob('**/package.json').scan({ cwd: join(folder, 'node_modules'), dot: true })) {
    // The package itself, and no folder inside it that has such a file too.
    if (!/(^|\/node_modules\/)(@[^/]+\/)?[^/@.][^/]*\/package\.json$/.test(path)) continue;
    const own = (await Bun.file(join(folder, 'node_modules', path)).json().catch(() => ({}))) as { name?: string; version?: string };
    if (own.name && own.version) found.set(`${own.name}@${own.version}`, { name: own.name, license: licenseOf(own) });
  }
  return [...found.values()];
}

if (import.meta.main) {
  const asked = process.argv.slice(2);
  const chosen = templates.filter(({ id }) => (asked.length ? asked.includes(id) : true)).map(({ id }) => id);
  const ready = chosen.filter((id) => existsSync(join(root, 'templates', id, 'node_modules')));
  const all = await Promise.all(ready.map(async (id) => ({ id, packages: await packagesIn(join(root, 'templates', id)) })));
  const bad = all.flatMap(({ id, packages }) => unclear(packages).map((one) => `✖ ${id}: ${one.name} says "${one.license}"`));
  for (const line of bad) console.error(line);
  if (bad.length) {
    console.error('\nRead its license. When it fits people who copy this, write down why in scripts/licenses.ts.');
    process.exit(1);
  }
  const without = chosen.filter((id) => !ready.includes(id));
  console.log(`✔ licenses: ${new Set(all.flatMap(({ packages }) => packages.map(({ name }) => name))).size} packages in ${ready.length} templates${without.length ? `. Not installed: ${without.join(', ')}` : ''}`);
}
