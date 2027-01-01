// Shared by the repo scripts: the manifest, and a runner that keeps output quiet unless something fails.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');

export interface Template {
  id: string; stone: number; name: string; version: string; status: 'ready' | 'building';
  for: string; setup: string; check: string; ci: string;
  /** Measures speed, or is heavy: runs with nothing beside it. */
  alone?: boolean;
  /** Its tests keep every core busy by themselves, so the gate runs nothing beside them. */
  everyCore?: boolean;
  /** File sets copied from shared/ by scripts/sync.ts. */
  shared?: string[];
  /** Paths of the demo content. bun run new --blank leaves them out and adds shared/blank/<id>/. */
  demo?: string[];
  /** The addresses of the demo: they leave the list of pages that every check opens. */
  demoPages?: string[];
  /** [accent, soft, on-accent] in light and dark, written into the DESIGN.md of the template. */
  accent?: Record<"light" | "dark", [string, string, string]>;
}

export const templates: Template[] = (await Bun.file(join(root, 'templates.json')).json()).templates;

/** Runs a shell command. Prints one line when it passes, and the whole output when it fails. */
export async function run(name: string, cmd: string, cwd = root): Promise<boolean> {
  const start = performance.now();
  const p = Bun.spawn(['sh', '-c', cmd], { cwd, stdout: 'pipe', stderr: 'pipe', env: { ...process.env, PATH: `${root}/node_modules/.bin:${process.env.PATH}`, FORCE_COLOR: '0' } });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  const time = `${((performance.now() - start) / 1000).toFixed(1)}s`;
  if (code === 0) console.log(`✔ ${name}  ${time}`);
  else console.error(`${out}${err}\n✖ ${name}  ${time}  (${cmd})`);
  return code === 0;
}

/** Files changed between two commits; everything counts as changed when there is no base. */
export function changed(base: string | undefined, head = 'HEAD'): string[] {
  const args = base && !/^0+$/.test(base) ? ['diff', '--name-only', base, head] : ['ls-files'];
  const r = Bun.spawnSync(['git', ...args], { cwd: root });
  if (r.exitCode !== 0) return changed(undefined);
  return r.stdout.toString().split('\n').filter(Boolean);
}

/** The templates a set of changed files can affect. */
export function affected(files: string[]): Template[] {
  return templates.filter((t) => files.some((f) => f.startsWith(`templates/${t.id}/`) || f.startsWith(`shared/blank/${t.id}/`) || (f.startsWith('shared/blank/fullstack/') && t.shared?.includes('fullstack')) || (/^shared\/blank\/[^/]+$/.test(f) && !!t.demo)));
}

/** The templates whose new projects change with these files, though they don't change themselves: what makes a project,
 * and what puts the blocks into it. `before` is the manifest as it was. A release raises a version there and no more. */
export function remade(files: string[], before: Template[] | null = null): Template[] {
  const makes = files.some((f) => ['scripts/new.ts', 'scripts/lib.ts', 'scripts/gate.ts'].includes(f));
  const adds = files.some((f) => /^scripts\/(all-blocks|broken|plans|races|restores)\.ts$/.test(f));
  const entry = (t?: Template) => JSON.stringify({ ...t, version: '' });
  const isOther = (t: Template) => files.includes('templates.json') && entry(before?.find(({ id }) => id === t.id)) !== entry(t);
  return templates.filter((t) => t.demo && (makes || (adds && takesBlocks(t)) || isOther(t)));
}

/** The manifest at a commit, or null when nobody knows. */
export function manifestAt(commit: string): Template[] | null {
  const r = Bun.spawnSync(['git', 'show', `${commit}:templates.json`], { cwd: root, stderr: 'ignore' });
  return r.exitCode === 0 ? (JSON.parse(r.stdout.toString()) as { templates: Template[] }).templates : null;
}

/** The template a name means: its id, or any part of it that fits only one template ("full-stack", "islands"). */
export function named(name: string | undefined): Template | undefined {
  if (!name) return undefined;
  const fits = templates.filter((t) => t.id.includes(name));
  return templates.find((t) => t.id === name) ?? (fits.length === 1 ? fits[0] : undefined);
}

/** Projects of these templates have `bun run add`. Every block has to fit into every one of them. */
export const takesBlocks = ({ id }: { id: string }) => existsSync(join(root, 'templates', id, 'scripts/add.ts'));
