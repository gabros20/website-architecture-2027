// bun run sync: copies shared/ files into the templates that use them. With --check it reports drift and writes nothing.
// A template must work alone, so it owns a copy; this keeps the copies identical. Which files: templates.json → shared.
// Only colours may differ. templates.json → accent holds [accent, soft, on-accent] for light and dark, and → colors holds
// what only this template needs, by name.
// A name that ends with / is a folder. All of it is ours, so a file that is gone in shared/ goes in the templates too.
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { root, templates } from './lib.ts';

const manifest = await Bun.file(join(root, 'templates.json')).json();
const sets: Record<string, Record<string, string>> = manifest.shared;
interface Colors { accent?: Record<'light' | 'dark', [string, string, string]>; colors?: Record<'light' | 'dark', Record<string, string>> }
/** DESIGN.md with this template's accent instead of the shared one, and its own colours after it. bun run tokens then
 * measures the contrast. */
function withColors(design: string, { accent, colors }: Colors): string {
  let theme: 'light' | 'dark' = 'light';
  return design.replace(/^  (light|dark):$|^    (accent|accent-soft|on-accent): "#\w+"$/gm, (line, name, role) => {
    if (name) { theme = name; return line; }
    const own = accent ? `    ${role}: "${accent[theme][['accent', 'accent-soft', 'on-accent'].indexOf(role)]}"` : line;
    const more = role === 'on-accent' ? Object.entries(colors?.[theme] ?? {}) : [];
    return [own, ...more.map(([key, value]) => `    ${key}: "${value}"`)].join('\n');
  });
}
const check = process.argv.includes('--check');
let [copied, drifted] = [0, 0];
const inside = (folder: string) => (existsSync(folder) ? [...new Bun.Glob('**/*').scanSync({ cwd: folder, dot: true })].filter((f) => !f.endsWith('.DS_Store')) : []);

// The index in site/ is a project made from the single HTML file, so it gets the same files.
const targets = [...templates.map((t) => ({ ...t, dir: `templates/${t.id}` })), { ...templates[0]!, dir: 'site' }];
for (const t of targets) {
  for (const set of t.shared ?? []) {
    if (!sets[set]) throw new Error(`templates.json: no shared set called ${set}`);
    const pairs = Object.entries(sets[set]).flatMap(([from, to]) => (from.endsWith('/') ? inside(join(root, 'shared', from)).map((f) => [from + f, to + f] as const) : [[from, to] as const]));
    for (const [from, to] of Object.entries(sets[set]).filter(([name]) => name.endsWith('/')))
      for (const f of inside(join(root, t.dir, to))) if (!existsSync(join(root, 'shared', from, f))) {
        if (check) { console.error(`✖ ${t.dir}/${to}${f} isn't in shared/${from}`); drifted++; } else { rmSync(join(root, t.dir, to, f)); copied++; }
      }
    for (const [from, to] of pairs) {
      const shared = await Bun.file(join(root, 'shared', from)).text();
      const text = from === 'DESIGN.md' ? withColors(shared, t) : shared;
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
console.log(check ? '✔ shared files are in sync' : `✔ sync: ${copied} files changed`);
