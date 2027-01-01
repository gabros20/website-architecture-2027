// bun scripts/blocks.ts [--check]: writes "What is in it" into the README of every block and the overview into
// docs/blocks.md, both from their code. It refuses a block without its sections, and two that need each other in a circle.
import { join } from 'node:path';
import { type Block, imports, LISTS as OF, readBlocks } from '../shared/fullstack/scripts/blocks.ts';
import { root } from './lib.ts';

const folder = join(root, 'shared/fullstack/blocks');
const overview = join(root, 'docs/blocks.md');
const SECTIONS = ['## What is in it', '## Where it stops', '## Build on it'];
/** Lines in files that are there already. A block that only brings its own files doesn't have it. */
const LAST = '## In your files';
/** Only for a block with pages. */
const OPEN = '## While a page is open';
const LISTS = Object.values(OF).filter((kind) => kind !== 'tables');
const [START, END] = ['<!-- blocks:start, written by scripts/blocks.ts -->', '<!-- blocks:end -->'];

export interface Facts {
  name: string; title: string; needs: string[]; pages: string[]; addresses: string[]; tables: string[]; settings: string[]; calls: string[]; lists: string[]; tests: string[];
}

const unique = (all: string[]) => [...new Set(all)].toSorted();
const found = (parts: { body: string }[], pattern: RegExp) => unique(parts.flatMap(({ body }) => [...body.matchAll(pattern)].map((m) => m[1]!)));
/** src/routes/_signed-in/open.$code.tsx is /open/<code> */
const address = (path: string) => `/${path.replace(/^src\/(routes|app\/\[lang\]|app)\//, '').replace(/(\/(page|route))?\.tsx?$/, '').replace(/^_signed-in\//, '').replaceAll('.', '/').replace(/\$(\w+)|\[(\w+)\]/g, (_, a, b) => `<${a ?? b}>`)}`;

export function factsOf(blocks: Map<string, Block>): Facts[] {
  const all = [...blocks.values()];
  return all.map(({ name, title, files, pieces }) => {
    const asked = [...files, ...pieces.map(({ into, body }) => ({ path: into, body }))].flatMap(({ path, body }) => imports(path, body)).filter((path) => !files.some((file) => file.path === path));
    const paths = files.map(({ path }) => path);
    const routes = paths.filter((path) => path.startsWith('src/routes/'));
    return {
      name, title, needs: unique(asked.flatMap((path) => all.find((other) => other.files.some((file) => file.path === path))?.name ?? [])),
      pages: unique(routes.filter((path) => path.endsWith('.tsx')).map((path) => address(path) + (path.includes('/_signed-in/') ? ' (signed in)' : ''))),
      addresses: unique(routes.filter((path) => path.endsWith('.ts')).map(address)),
      // A test may bring a table of its own.
      tables: found(files.filter(({ path }) => !/\.(test|spec)\.ts$/.test(path)), /pgTable\(\s*"(\w+)"/g),
      settings: found(pieces.filter(({ into }) => into === '.env.example'), /^(?:# )?([A-Z][A-Z\d_]+)=/gm),
      calls: found(files.filter(({ path }) => /\/(store|http|page|projects)\.server\.ts$|\/csv\.ts$|^src\/server\/|wake\.server\.ts$/.test(path) && !/\.test\.ts$/.test(path)), /^export (?:async )?(?:const|function\*?) ([a-z]\w*)/gm),
      lists: LISTS.filter((kind) => paths.some((path) => path.startsWith('src/features/') && path.endsWith(`/${kind}.server.ts`))),
      tests: unique(paths.filter((path) => /\.(test|spec)\.ts$/.test(path))),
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

/** Two blocks with the same table, setting or address: together one of them would be wrong. */
export const twice = (all: Facts[]) => (['tables', 'settings', 'pages', 'addresses'] as const).flatMap((kind) => {
  const by = Map.groupBy(all.flatMap((one) => one[kind].map((what) => ({ what, name: one.name }))), ({ what }) => what);
  return [...by].flatMap(([what, has]) => (has.length > 1 ? [`${has.map(({ name }) => name).join(' and ')} both have ${what} (${kind})`] : []));
});

/** Whether it says something under OPEN. */
export const saysWhatChanges = (text: string) => /^- /m.test(text.split(`\n${OPEN}\n`)[1]?.split('\n## ')[0] ?? '');

/** What is wrong with the sections of a README: each is there once, in order, and says something. */
export function gaps(text: string): string[] {
  const words = text.replace(/^```[^]*?^```$/gm, '[code]');
  const heads = SECTIONS.map((head) => words.split('\n').flatMap((line, i) => (line === head ? [i] : [])));
  const errors = SECTIONS.flatMap((head, i) => (heads[i]!.length === 1 ? [] : [`needs "${head}" once`]));
  if (errors.length) return errors;
  const last = words.split('\n').flatMap((line, i) => (line === LAST ? [i] : []));
  if (last.length > 1 || (last.length && last[0]! < heads.at(-1)![0]!)) errors.push(`has "${LAST}" twice or not at its end`);
  if (heads.some(([at], i) => i > 0 && at! < heads[i - 1]![0]!)) errors.push(`has its sections in another order than ${SECTIONS.join(', ')}`);
  for (const head of ['## Where it stops', '## Build on it']) if (!/^- /m.test(words.split(`${head}\n`)[1]!.split('\n## ')[0]!)) errors.push(`says nothing under "${head}"`);
  if (!words.split('## Build on it\n')[1]!.split('\n## ')[0]!.includes('- **Keep:**')) errors.push('does not say what to keep ("- **Keep:** …") under "## Build on it"');
  return errors;
}

const code = (all: string[]) => all.map((one) => (one.endsWith(' (signed in)') ? `\`${one.slice(0, -12)}\` (signed in)` : `\`${one}\``)).join(', ');
const links = (all: string[], to: string) => all.map((name) => `[${name}](${to}${name}/README.md)`).join(', ');

export const inside = (one: Facts, usedBy: string[]) => {
  const rows: [string, string][] = [
    ['Brings along', links(one.needs, '../')], ['Used by', links(usedBy, '../')], ['Pages', code(one.pages) || 'none'], ['Addresses', code(one.addresses)],
    ['Tables', code(one.tables)], ['Settings', code(one.settings)], ['To call from your code', code(one.calls)], ['Adds itself to', code(one.lists.map((kind) => `server/${kind}.ts`))], ['Tests', code(one.tests)],
  ];
  return `| | |\n| --- | --- |\n${rows.filter(([, value]) => value).map((row) => `| ${row.join(' | ')} |`).join('\n')}\n`;
};

const table = (all: Facts[]) => {
  const to = '../shared/fullstack/blocks/';
  const line = (one: Facts) => `| [\`${one.name}\`](${to}${one.name}/README.md) | ${one.title} | ${links(one.needs, to) || ' '} | ${code(one.pages) || ' '} | ${code(one.tables) || ' '} |`;
  const head = '| Block | What it is | Brings along | Pages | Tables |\n| --- | --- | --- | --- | --- |\n';
  const [ready, half] = [all.filter((one) => one.pages.length), all.filter((one) => !one.pages.length)];
  return `### With pages, ready to use\n\n${head}${ready.map(line).join('\n')}\n\n### Without pages, to call from yours\n\n${head}${half.map(line).join('\n')}\n`;
};

/** What the files should say, and what is wrong. */
export async function look() {
  const blocks = readBlocks(folder);
  const all = factsOf(blocks);
  const errors = [...blocks].flatMap(([name, { readme }]) => gaps(readme).map((gap) => `blocks/${name}/README.md ${gap}`));
  errors.push(...all.filter(({ name, pages }) => pages.length && !saysWhatChanges(blocks.get(name)!.readme)).map(({ name }) => `blocks/${name}/README.md has pages and needs "${OPEN}": what happens when something changes meanwhile, or an answer gets lost`));
  errors.push(...all.filter(({ name, pages }) => pages.length && !blocks.get(name)!.files.some(({ path }) => path.endsWith('/states.tsx'))).map(({ name }) => `blocks/${name} has pages and needs a states.tsx: every way in which they can look, for bun run states`));
  const round = circle(all);
  if (round) errors.push(`These blocks need each other: ${round.join(' → ')}`);
  errors.push(...twice(all));
  const files = new Map<string, string>();
  if (!errors.length)
    for (const one of all) {
      const usedBy = all.filter(({ needs }) => needs.includes(one.name)).map(({ name }) => name);
      files.set(join(folder, one.name, 'README.md'), blocks.get(one.name)!.readme.replace(/(^## What is in it\n)[^]*?(?=^## )/m, (_, head) => `${head}\n${inside(one, usedBy)}\n`));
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
