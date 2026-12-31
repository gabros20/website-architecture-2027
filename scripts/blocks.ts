// bun scripts/blocks.ts [--check]: writes "What is in it" into every recipe and the overview into docs/blocks.md, both
// from the code of the recipes. It refuses a recipe without its sections, and two that need each other in a circle.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Block, blocks, imports } from '../shared/fullstack/scripts/add.ts';
import { root } from './lib.ts';

const folder = join(root, 'shared/fullstack/recipes/references');
const overview = join(root, 'docs/blocks.md');
const SECTIONS = ['## What is in it', '## Where it stops', '## Build on it', '## The code'];
const LISTS = ['jobs', 'keep', 'rounds', 'watches', 'repairs', 'stops', 'leaving'];
const [START, END] = ['<!-- blocks:start, written by scripts/blocks.ts -->', '<!-- blocks:end -->'];

export interface Facts {
  name: string; title: string; needs: string[]; pages: string[]; addresses: string[]; tables: string[]; settings: string[]; calls: string[]; lists: string[]; tests: string[];
}

const unique = (all: string[]) => [...new Set(all)].toSorted();
const found = (parts: Block[], pattern: RegExp) => unique(parts.flatMap(({ body }) => [...body.matchAll(pattern)].map((m) => m[1]!)));
/** src/routes/_signed-in/open.$code.tsx is /open/<code> */
const address = (path: string) => `/${path.replace(/^src\/(routes|app\/\[lang\]|app)\//, '').replace(/(\/(page|route))?\.tsx?$/, '').replace(/^_signed-in\//, '').replaceAll('.', '/').replace(/\$(\w+)|\[(\w+)\]/g, (_, a, b) => `<${a ?? b}>`)}`;

export function factsOf(recipes: Map<string, string>): Facts[] {
  const parts = new Map([...recipes].map(([name, text]) => [name, blocks(text)]));
  const needsOf = (name: string) => {
    const own = parts.get(name)!;
    const files = own.flatMap((block) => imports((block.title ?? block.into ?? '')!, block.body)).filter((path) => !own.some(({ title }) => title === path));
    return unique(files.flatMap((path) => [...parts].find(([, theirs]) => theirs.some(({ title }) => title === path))?.[0] ?? []));
  };
  return [...recipes].map(([name, text]) => {
    const own = parts.get(name)!;
    const files = own.flatMap(({ title }) => title ?? []);
    const routes = files.filter((path) => path.startsWith('src/routes/'));
    return {
      name, title: /^# (.*)$/m.exec(text)![1]!, needs: needsOf(name),
      pages: unique(routes.filter((path) => path.endsWith('.tsx')).map((path) => address(path) + (path.includes('/_signed-in/') ? ' (signed in)' : ''))),
      addresses: unique(routes.filter((path) => path.endsWith('.ts')).map(address)),
      tables: found(own, /pgTable\(\s*"(\w+)"/g),
      settings: found(own.filter(({ into }) => into === '.env.example'), /^(?:# )?([A-Z][A-Z\d_]+)=/gm),
      calls: found(own.filter(({ title }) => /\/(store|http)\.server\.ts$|^src\/server\/|wake\.server\.ts$/.test(title ?? '') && !/\.test\.ts$/.test(title!)), /^export (?:async )?(?:const|function\*?) ([a-z]\w*)/gm),
      lists: LISTS.filter((kind) => files.some((path) => path.startsWith('src/features/') && path.endsWith(`/${kind}.server.ts`))),
      tests: unique(files.filter((path) => /\.(test|spec)\.ts$/.test(path))),
    };
  });
}

/** The first circle, such as ["a", "b", "a"], or null. A block may need smaller ones and never the ones made of it. */
export function circle(all: Pick<Facts, 'name' | 'needs'>[]): string[] | null {
  const needs = new Map(all.map((one) => [one.name, one.needs]));
  const walk = (name: string, way: string[]): string[] | null => {
    if (way.includes(name)) return [...way.slice(way.indexOf(name)), name];
    for (const next of needs.get(name) ?? []) { const got = walk(next, [...way, name]); if (got) return got; }
    return null;
  };
  for (const { name } of all) { const got = walk(name, []); if (got) return got; }
  return null;
}

/** What is wrong with the sections of a recipe: each is there once, in order, and says something. */
export function gaps(text: string): string[] {
  const words = text.replace(/^```[^]*?^```$/gm, '[code]');
  const heads = SECTIONS.map((head) => words.split('\n').flatMap((line, i) => (line === head ? [i] : [])));
  const errors = SECTIONS.flatMap((head, i) => (heads[i]!.length === 1 ? [] : [`needs "${head}" once`]));
  if (errors.length) return errors;
  if (heads.some(([at], i) => i > 0 && at! < heads[i - 1]![0]!)) errors.push(`has its sections in another order than ${SECTIONS.join(', ')}`);
  for (const head of ['## Where it stops', '## Build on it']) if (!/^- /m.test(words.split(`${head}\n`)[1]!.split('\n## ')[0]!)) errors.push(`says nothing under "${head}"`);
  if (!words.split('## Build on it\n')[1]!.split('\n## ')[0]!.includes('- **Keep:**')) errors.push('does not say what to keep ("- **Keep:** …") under "## Build on it"');
  return errors;
}

const code = (all: string[]) => all.map((one) => (one.endsWith(' (signed in)') ? `\`${one.slice(0, -12)}\` (signed in)` : `\`${one}\``)).join(', ');
const links = (all: string[], to: string) => all.map((name) => `[${name}](${to}${name}.md)`).join(', ');

export const inside = (one: Facts, usedBy: string[]) => {
  const rows: [string, string][] = [
    ['Brings along', links(one.needs, '')], ['Used by', links(usedBy, '')], ['Pages', code(one.pages) || 'none'], ['Addresses', code(one.addresses)],
    ['Tables', code(one.tables)], ['Settings', code(one.settings)], ['To call from your code', code(one.calls)], ['Adds itself to', code(one.lists.map((kind) => `server/${kind}.ts`))], ['Tests', code(one.tests)],
  ];
  return `| | |\n| --- | --- |\n${rows.filter(([, value]) => value).map((row) => `| ${row.join(' | ')} |`).join('\n')}\n`;
};

const table = (all: Facts[]) => {
  const to = '../shared/fullstack/recipes/references/';
  const line = (one: Facts) => `| [\`${one.name}\`](${to}${one.name}.md) | ${one.title} | ${links(one.needs, to) || ' '} | ${code(one.pages) || ' '} | ${code(one.tables) || ' '} |`;
  const head = '| Block | What it is | Brings along | Pages | Tables |\n| --- | --- | --- | --- | --- |\n';
  const [ready, half] = [all.filter((one) => one.pages.length), all.filter((one) => !one.pages.length)];
  return `### With pages, ready to use\n\n${head}${ready.map(line).join('\n')}\n\n### Without pages, to call from yours\n\n${head}${half.map(line).join('\n')}\n`;
};

/** What the files should say, and what is wrong. */
export async function look() {
  const recipes = new Map(readdirSync(folder).toSorted().map((file) => [file.replace(/\.md$/, ''), readFileSync(join(folder, file), 'utf8')]));
  const all = factsOf(recipes);
  const errors = [...recipes].flatMap(([name, text]) => gaps(text).map((gap) => `recipes/references/${name}.md ${gap}`));
  const round = circle(all);
  if (round) errors.push(`These blocks need each other: ${round.join(' → ')}`);
  const files = new Map<string, string>();
  if (!errors.length)
    for (const one of all) {
      const usedBy = all.filter(({ needs }) => needs.includes(one.name)).map(({ name }) => name);
      files.set(join(folder, `${one.name}.md`), recipes.get(one.name)!.replace(/(^## What is in it\n)[^]*?(?=^## )/m, (_, head) => `${head}\n${inside(one, usedBy)}\n`));
    }
  const page = await Bun.file(overview).text();
  if (page.split(START).length !== 2 || page.split(END).length !== 2) errors.push('docs/blocks.md has lost the place for its overview');
  else files.set(overview, `${page.split(START)[0]}${START}\n\n${table(all)}\n${END}${page.split(END)[1]}`);
  const old = [];
  for (const [path, text] of files) if ((await Bun.file(path).text()) !== text) old.push([path, text] as const);
  return { errors, old, count: all.length };
}

if (import.meta.main) {
  const { errors, old, count } = await look();
  for (const error of errors) console.error(`✖ ${error}`);
  if (errors.length) process.exit(1);
  if (process.argv.includes('--check')) {
    for (const [path] of old) console.error(`✖ ${path} is older than the code of the blocks`);
    process.exit(old.length ? 1 : 0);
  }
  for (const [path, text] of old) await Bun.write(path, text);
  console.log(`✔ blocks: ${count}, ${old.length} files written`);
}
