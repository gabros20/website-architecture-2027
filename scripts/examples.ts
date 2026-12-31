// The examples in the guides of the blocks are compiled in a project that has all of them. Those with `into` are lines
// that the installer puts in, so they run anyway. The others are written for somebody to copy, and nothing else reads them.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib.ts';

/** What an example may use without saying where it comes from: `stage.ts` has the names that stand for the reader's own. */
export function complete(example: string, known: Map<string, string>) {
  const lines = example.split('\n');
  const own = lines.filter((line) => line.startsWith('import ')).join('\n');
  const body = lines.filter((line) => !line.startsWith('import ')).join('\n');
  const code = body.replace(/\/\/.*$/gm, '');
  const has = own.replace(/ from .*$/gm, '');
  const from = new Map<string, string[]>();
  for (const [name, path] of known)
    if (new RegExp(`(?<!\\w|(?<!\\.\\.)\\.)${name}\\b(?!:)`).test(code) && !new RegExp(`\\b${name}\\b`).test(has) && !new RegExp(`(const|let) (\\[|\\{ )?${name}\\b`).test(code)) from.set(path, [...(from.get(path) ?? []), name]);
  const imports = [...from].map(([path, names]) => `import { ${names.join(', ')} } from "${path}";`);
  return [own, ...imports, /^export /m.test(body) ? body : `export async function example() {\n${body}\nreturn undefined;\n}`, ''].join('\n');
}

/** Every plain example of a guide, with its line. */
export const examplesIn = (guide: string) => [...guide.matchAll(/^```tsx?\n([\s\S]*?)^```/gm)].map((m) => ({ line: guide.slice(0, m.index).split('\n').length, text: m[1]! }));

const DRIZZLE = ['and', 'eq', 'isNull', 'lt', 'sql'];
/** Writes them into the project, compiles, and takes them out again. */
export async function compile(project: string) {
  const blocks = join(root, 'shared/fullstack/blocks');
  const folder = join(project, 'src/features/example');
  const known = new Map(DRIZZLE.map((name) => [name, 'drizzle-orm']));
  const stage = join(root, 'shared/fullstack/together/example');
  const exported = async (path: string) => [...(await Bun.file(path).text()).matchAll(/^export (?:declare |async )?(?:const|function) (\w+)/gm)].map((m) => m[1]!);
  const guides = [...readdirSync(blocks).filter((name) => !name.includes('.')).map((name) => [name, join(blocks, name, 'README.md')] as const), ['blocks', join(root, 'docs/blocks.md')] as const];
  for (const [name] of guides) {
    const its = join(project, 'src/features', name);
    for (const file of existsSync(its) ? readdirSync(its).filter((one) => one.endsWith('.server.ts') && one !== 'tables.server.ts') : [])
      for (const one of await exported(join(its, file))) if (!known.has(one)) known.set(one, `../${name}/${file}`);
  }
  mkdirSync(folder, { recursive: true });
  for (const file of readdirSync(stage)) {
    await Bun.write(join(folder, file), Bun.file(join(stage, file)));
    for (const one of await exported(join(stage, file))) known.set(one, `./${file}`);
  }
  const all: string[] = [];
  for (const [name, path] of guides)
    for (const { line, text } of examplesIn(await Bun.file(path).text())) {
      all.push(`${name}-${line}.ts`);
      await Bun.write(join(folder, all.at(-1)!), complete(text, known));
    }
  // The jobs that the examples plan are the reader's own too.
  const list = join(project, 'src/server/jobs.ts');
  const jobs = await Bun.file(list).text();
  await Bun.write(list, `${jobs}export { draw, picture } from "../features/example/stage.ts";\n`);
  // Only whether it compiles. An example leaves things unused, and in Next.js the script for types also asks the linter.
  const { scripts } = (await Bun.file(join(project, 'package.json')).json()) as { scripts: { types: string } };
  const types = scripts.types.replace(' && bun run lint', '');
  const run = Bun.spawnSync(['sh', '-c', types], { cwd: project, env: { ...process.env, PATH: `${join(project, 'node_modules/.bin')}:${process.env.PATH}` } });
  await Bun.write(list, jobs);
  rmSync(folder, { recursive: true });
  const said = `${run.stdout}${run.stderr}`;
  if (run.exitCode) console.error(said);
  console.log(`${run.exitCode ? '✖' : '✔'} examples: ${all.length} from the guides${run.exitCode ? ", and not all compile" : ' compile'}`);
  return run.exitCode === 0 && all.length > 0;
}
if (import.meta.main) process.exit((await compile(Bun.argv[2]!)) ? 0 : 1);
