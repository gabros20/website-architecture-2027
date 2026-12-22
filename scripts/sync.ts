// bun run sync: copies shared/ files into the templates that use them. With --check it reports drift and writes nothing.
// A template must work alone, so it owns a copy; this keeps the copies identical. Which files: templates.json → shared.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { root, templates } from './lib.ts';

const manifest = await Bun.file(join(root, 'templates.json')).json();
const sets: Record<string, Record<string, string>> = manifest.shared;
const check = process.argv.includes('--check');
let [copied, drifted] = [0, 0];

for (const t of templates) {
  for (const set of t.shared ?? []) {
    if (!sets[set]) throw new Error(`templates.json: no shared set called ${set}`);
    for (const [from, to] of Object.entries(sets[set])) {
      const text = await Bun.file(join(root, 'shared', from)).text();
      const path = join(root, 'templates', t.id, to);
      const file = Bun.file(path);
      if ((await file.exists()) && (await file.text()) === text) continue;
      if (check) { console.error(`✖ templates/${t.id}/${to} differs from shared/${from}. Edit shared/, then bun run sync`); drifted++; continue; }
      mkdirSync(dirname(path), { recursive: true });
      await Bun.write(path, text);
      if (to.endsWith('.sh')) Bun.spawnSync(['chmod', '+x', path]);
      copied++;
    }
  }
}
if (drifted) process.exit(1);
console.log(check ? '✔ shared files are in sync' : `✔ sync: ${copied} files copied`);
