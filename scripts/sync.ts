// bun run sync: copies shared/ files into the templates that use them. With --check it reports drift and writes nothing.
// A template must work alone, so it owns a copy; this keeps the copies identical. Which files: templates.json → shared.
// One thing may differ: the accent colour. templates.json → accent holds [accent, soft, on-accent] for light and dark.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { root, templates } from './lib.ts';

const manifest = await Bun.file(join(root, 'templates.json')).json();
const sets: Record<string, Record<string, string>> = manifest.shared;
/** DESIGN.md with this template's accent instead of the shared one. bun run tokens then measures its contrast. */
function withAccent(design: string, accent: Record<'light' | 'dark', [string, string, string]>): string {
  let theme: 'light' | 'dark' = 'light';
  return design.replace(/^  (light|dark):$|^    (accent|accent-soft|on-accent): "#\w+"$/gm, (line, name, role) => {
    if (name) { theme = name; return line; }
    return `    ${role}: "${accent[theme][['accent', 'accent-soft', 'on-accent'].indexOf(role)]}"`;
  });
}
const check = process.argv.includes('--check');
let [copied, drifted] = [0, 0];

// The index in site/ is a project made from the single HTML file, so it gets the same files.
const targets = [...templates.map((t) => ({ ...t, dir: `templates/${t.id}` })), { ...templates[0]!, dir: 'site' }];
for (const t of targets) {
  for (const set of t.shared ?? []) {
    if (!sets[set]) throw new Error(`templates.json: no shared set called ${set}`);
    for (const [from, to] of Object.entries(sets[set])) {
      const shared = await Bun.file(join(root, 'shared', from)).text();
      const text = from === 'DESIGN.md' && t.accent ? withAccent(shared, t.accent) : shared;
      const path = join(root, t.dir, to);
      const file = Bun.file(path);
      if ((await file.exists()) && (await file.text()) === text) continue;
      if (check) { console.error(`✖ ${t.dir}/${to} differs from shared/${from}. Edit shared/, then bun run sync`); drifted++; continue; }
      mkdirSync(dirname(path), { recursive: true });
      await Bun.write(path, text);
      if (to.endsWith('.sh') || to.startsWith('.githooks/')) Bun.spawnSync(['chmod', '+x', path]);
      copied++;
    }
  }
}
if (drifted) process.exit(1);
console.log(check ? '✔ shared files are in sync' : `✔ sync: ${copied} files copied`);
