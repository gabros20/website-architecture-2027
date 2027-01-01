// bun scripts/map.ts [template]: what hangs together with what, read from the code and from nothing else.
// A project is looked at as it is with every block in it, without writing one: that is where two parts can miss each other.
// An import that leads nowhere is TypeScript's business. This looks at what is tied together by a name only: a job and who
// queues it, a setting and who reads it, a table and who fills it, a function and who calls it, a document and the code it names.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Block, imports, LISTS, planFor, readBlocks } from '../shared/fullstack/scripts/blocks.ts';
import { root, templates } from './lib.ts';

export interface Part { id: string; kind: 'block' | 'feature' | 'base'; title: string; files: string[]; tables: string[]; settings: string[]; jobs: string[]; pages: string[]; open: string[] }
/** `how`: calls a function, fills or reads a table, queues a job, adds itself to a list. `what` names it, `at` is where. */
export interface Tie { from: string; to: string; how: 'calls' | 'table' | 'job' | 'list'; what: string; at: string }
export interface End { kind: 'job' | 'setting' | 'table' | 'export' | 'address' | 'word'; what: string; part: string; at: string; says: string }
export interface Code { id: string; parts: Part[]; ties: Tie[]; ends: End[]; files: number }

const isTest = (path: string) => /\.(test|spec)\.tsx?$|^tests\/|\.fake\.ts$/.test(path);
/** A library fills and reads these: the login service, and the one that lets other apps sign in. */
const BY_A_LIBRARY = /^(user|session|account|verification|rate_limit|two_factor|jwks|oauth_\w+)$/;
/** The client of E2B reads these by itself. */
const READ_BY_A_LIBRARY = /^E2B_(API|SANDBOX)_URL$/;
const lineOf = (body: string, at: number) => body.slice(0, at).split('\n').length;
/** Comments are words about code. A name in one is no use of it. */
export const bare = (body: string) => body.replace(/\/\*[^]*?\*\/|^\s*\/\/.*$|(?<=[\s;,({])\/\/ .*$/gm, (text) => text.replace(/[^\n]/g, ' '));

/** Every file of a project with all blocks in it, and which block brought which. */
export function composed(id: string, blocks: Map<string, Block>) {
  const at = join(root, 'templates', id);
  const files = new Map<string, string>();
  for (const path of Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard', 'src', 'tests', 'scripts', 'deploy', 'agents', 'teams', '.env.example', '*.config.ts'], { cwd: at }).stdout.toString().split('\n'))
    if (/\.(tsx?|yml|example)$/.test(path) && existsSync(join(at, path))) files.set(path, readFileSync(join(at, path), 'utf8'));
  const owner = new Map<string, string>();
  if (existsSync(join(at, '.agents/skills/blocks')) || existsSync(join(at, 'scripts/add.ts'))) {
    const plan = planFor(at, blocks, [...blocks.keys()]);
    if (plan.problems.length) throw new Error(`${id}: ${plan.problems.join('\n')}`);
    for (const [path, body] of plan.files) files.set(path, body);
    for (const [name, block] of blocks) for (const { path } of block.files) if (plan.files.has(path)) owner.set(path, name);
  }
  return { files, owner };
}

/** The names that a file takes from another one. `import * as all` takes them all. */
function taken(body: string) {
  const all: { from: string; names: string[]; at: number }[] = [];
  for (const m of body.matchAll(/(?:^|\n)(?:import|export)\s+(?:type\s+)?([^;"']*?)\s*from\s*["'](\.[^"']+)["']/g)) {
    const [, what, from] = m;
    const names = /\{([^}]*)\}/.exec(what!)?.[1]?.split(',').map((one) => one.trim().replace(/^type /, '').split(' as ')[0]!.trim()).filter(Boolean) ?? [];
    if (what!.includes('*')) names.push('*');
    if (/^\w+/.test(what!.replace(/^type /, ''))) names.push('default');
    all.push({ from: from!, names, at: m.index + 1 });
  }
  for (const m of body.matchAll(/import\(\s*["'](\.[^"']+)["']\s*\)/g)) all.push({ from: m[1]!, names: ['*'], at: m.index });
  return all;
}

const given = (body: string) => [
  ...[...body.matchAll(/^export (?:default )?(?:async )?(const|let|function\*?|class|interface|type|enum) (\w+)/gm)].map((m) => ({ name: m[2]!, isType: /interface|type/.test(m[1]!), at: m.index })),
  ...[...body.matchAll(/^export const \{([^}]*)\}|^export \{([^}]*)\}/gm)].flatMap((m) => (m[1] ?? m[2])!.split(',').map((one) => one.trim().split(/ as |: /).at(-1)!).filter(Boolean).map((name) => ({ name, isType: false, at: m.index }))),
];

export function mapOf(id: string, files: Map<string, string>, owner = new Map<string, string>(), titles = new Map<string, string>()): Code {
  const partOf = (path: string) => owner.get(path) ?? /^src\/features\/([^/]+)\//.exec(path)?.[1] ?? 'base';
  const parts = new Map<string, Part>();
  for (const path of files.keys()) {
    const name = partOf(path);
    if (!parts.has(name)) parts.set(name, { id: name, kind: titles.has(name) ? 'block' : name === 'base' ? 'base' : 'feature', title: titles.get(name) ?? '', files: [], tables: [], settings: [], jobs: [], pages: [], open: [] });
    parts.get(name)!.files.push(path);
  }
  const code = new Map([...files].filter(([path]) => /\.tsx?$/.test(path) && !path.endsWith('.gen.ts')).map(([path, body]) => [path, bare(body)]));
  const src = [...code].filter(([path]) => path.startsWith('src/'));
  const [ties, ends]: [Tie[], End[]] = [[], []];

  // Who calls what. Names that go through a list (src/server/jobs.ts) reach it by "*".
  const used = new Map<string, Set<string>>();
  const tables = new Map<string, { name: string; path: string }>();
  for (const [path, body] of src) for (const m of body.matchAll(/^export const (\w+) = pgTable\(\s*"(\w+)"/gm)) { tables.set(`${path}#${m[1]}`, { name: m[2]!, path }); parts.get(partOf(path))!.tables.push(m[2]!); }
  const touched = new Map<string, { fills: number; reads: number }>();
  for (const [path, body] of code)
    for (const { from, names, at } of taken(body)) {
      const to = imports(path, `from "${from}"`)[0]!;
      const hit = [to, `${to}.ts`, `${to}.tsx`, to.replace(/\.js$/, '.ts')].find((one) => code.has(one));
      if (!hit) continue;
      for (const name of names) {
        if (!isTest(path)) { if (!used.has(hit)) used.set(hit, new Set()); used.get(hit)!.add(name); }
        const table = tables.get(`${hit}#${name}`);
        if (table) {
          const now = touched.get(table.name) ?? { fills: 0, reads: 0 };
          // keep.server.ts only throws away what is too old.
          if (!isTest(path) && !path.endsWith('/keep.server.ts')) { now.fills += Number(new RegExp(`insert\\(\\s*${name}\\b`).test(body)); now.reads += Number(new RegExp(`(?:from|Join|\\$count|update|delete|returning)\\(\\s*${name}\\b|\\b${name}\\.\\w`).test(body)); }
          touched.set(table.name, now);
        }
        const [a, b] = [partOf(path), partOf(hit)];
        // src/server/jobs.ts names every feature with jobs. It needs none of them: they plug themselves in.
        if (path in LISTS) { if (a !== b) ties.push({ from: b, to: a, how: 'list', what: LISTS[path as keyof typeof LISTS], at: `${path}:${lineOf(body, at)}` }); }
        else if (a !== b && !isTest(path)) ties.push({ from: a, to: b, how: table ? 'table' : 'calls', what: table?.name ?? name, at: `${path}:${lineOf(body, at)}` });
      }
    }

  // Jobs: the name of an export is the kind, and later(tx, "kind", …) asks for it.
  const works = new Map<string, string>();
  for (const [path, body] of src) if (path.endsWith('/jobs.server.ts') && path.startsWith('src/features/')) for (const { name, isType } of given(body)) if (!isType) { works.set(name, path); parts.get(partOf(path))!.jobs.push(name); }
  const queued = new Set<string>();
  for (const [path, body] of src)
    for (const m of body.matchAll(/\blater\(\s*[\w.]+,\s*"(\w+)"/g)) {
      if (isTest(path)) continue;
      queued.add(m[1]!);
      const work = works.get(m[1]!);
      const at = `${path}:${lineOf(body, m.index)}`;
      if (!work) ends.push({ kind: 'job', what: m[1]!, part: partOf(path), at, says: 'is queued, and nothing does it' });
      else if (partOf(work) !== partOf(path)) ties.push({ from: partOf(path), to: partOf(work), how: 'job', what: m[1]!, at });
    }
  for (const [name, path] of works) if (!queued.has(name)) ends.push({ kind: 'job', what: name, part: partOf(path), at: path, says: 'can be done, and nobody queues it' });

  // Settings: what .env.example offers somebody has to read, in the code or in what starts it.
  const all = [...files].filter(([path]) => path !== '.env.example' && !/\.(yml|json)$/.test(path)); // those hand it on, and read nothing
  for (const m of (files.get('.env.example') ?? '').matchAll(/^(?:# ?)?([A-Z][A-Z\d_]+)=/gm)) {
    const name = m[1]!;
    const readers = all.filter(([path, body]) => new RegExp(`\\b${name}\\b(?!: z\\.)`).test(code.get(path) ?? body));
    for (const [path] of readers) if (!isTest(path) && !parts.get(partOf(path))!.settings.includes(name)) parts.get(partOf(path))!.settings.push(name);
    if (!READ_BY_A_LIBRARY.test(name) && !readers.some(([path]) => !isTest(path))) ends.push({ kind: 'setting', what: name, part: 'base', at: '.env.example', says: 'can be set, and nobody reads it' });
  }

  // Tables that only fill up, or that nobody fills.
  for (const [key, { name, path }] of tables) {
    if (BY_A_LIBRARY.test(name)) continue;
    const { fills, reads } = touched.get(name) ?? { fills: 0, reads: 0 };
    if (!fills || !reads) ends.push({ kind: 'table', what: name, part: partOf(path), at: key.split('#')[0]!, says: !fills && !reads ? 'is there, and nobody uses it' : fills ? 'is filled, and nobody reads it' : 'is read, and no insert fills it' });
  }

  // What is exported and nobody in the app takes: for you to call, or forgotten.
  for (const [path, body] of src) {
    if (isTest(path) || /^src\/(routes|app|words)\//.test(path) || /^src\/(router|start|proxy|instrumentation)/.test(path)) continue;
    const users = used.get(path);
    if (users?.has('*')) continue;
    for (const { name, isType, at } of given(body)) {
      if (isType || users?.has(name) || /^export default/.test(body.slice(at))) continue;
      // Used further down in its own file: only the word "export" is too much, or a test wants it.
      if (body.split(new RegExp(`\\b${name}\\b`)).length > 2) continue;
      parts.get(partOf(path))!.open.push(name);
      ends.push({ kind: 'export', what: name, part: partOf(path), at: `${path}:${lineOf(body, at)}`, says: 'is given, and nobody in here takes it' });
    }
  }

  // Addresses of our own that the code asks for.
  const doors = [...files.keys()].flatMap((path) => {
    const way = /^src\/routes\/(api\/.*)\.ts$/.exec(path)?.[1]?.replace(/\/index$/, '').replaceAll('.', '/') ?? /^src\/app\/(api\/.*)\/route\.ts$/.exec(path)?.[1];
    return way ? [new RegExp(`^/${way.replaceAll('[.]', '.').replace(/\$\w+|\[\w+\]/g, '[^/]+').replace(/\/(\$|\[\.\.\.\w+\])$/, '/.*')}$`)] : [];
  });
  if (doors.length)
    for (const [path, body] of src)
      for (const m of body.matchAll(/["`](\/api\/[\w/$.{}-]+)["`?]/g)) {
        const way = m[1]!.replace(/\$\{[^}]*\}/g, 'x').replace(/\/$/, '');
        if (!isTest(path) && !doors.some((door) => door.test(way) || door.test(`${way}/x`))) ends.push({ kind: 'address', what: m[1]!, part: partOf(path), at: `${path}:${lineOf(body, m.index)}`, says: 'is asked for, and no route answers' });
      }
  for (const part of parts.values()) part.pages = part.files.flatMap((path) => (/^src\/(routes|app)\//.test(path) && !isTest(path) ? [path] : []));
  return { id, parts: [...parts.values()], ties, ends, files: src.length };
}

/** The code in a README: what stands in backticks. What is written from the code doesn't count, it can't be wrong. */
export const codeIn = (readme: string) =>
  [...readme.replace(/^## What is in it\n[^]*?(?=^## |(?![^]))/m, '').matchAll(/^```[^]*?^```|`[^`\n]+`/gm)].map(([text]) => text).join('\n');

/** What a block offers, nobody here takes, and its own README doesn't show: whoever copies it would never find it. */
export const unsaid = (ends: End[], blocks: Map<string, { readme: string }>) =>
  ends.filter(({ kind, part, what }) => kind === 'export' && blocks.has(part) && !new RegExp(`\\b${what}\\b`).test(codeIn(blocks.get(part)!.readme)));

/** `boxOf()` in a document has to be somewhere in the code. */
export const gone = (text: string, words: Set<string>) =>
  [...new Set([...text.replace(/^```[^]*?^```$/gm, '').matchAll(/`([a-z]\w*)\([^`]*\)`/g)].map(([, name]) => name!))].filter((name) => !words.has(name));

export const WITH_CODE = templates.filter(({ id }) => /^[45678]-/.test(id)).map(({ id }) => id);

/** Every connection that leads nowhere, in every project that can be made from here. Nothing in it is a matter of taste. */
export const BROKEN = new Set<End['kind']>(['job', 'setting', 'table', 'address']);

export function look() {
  const blocks = readBlocks(join(root, 'shared/fullstack/blocks'));
  const titles = new Map([...blocks].map(([name, { title }]) => [name, title]));
  const words = new Set<string>();
  const maps = WITH_CODE.map((id) => {
    const { files, owner } = composed(id, blocks);
    for (const body of files.values()) for (const [word] of body.matchAll(/\b[a-z]\w+/g)) words.add(word);
    return mapOf(id, files, owner, owner.size ? titles : new Map());
  });
  // The same file stands in several templates. What one of them takes is in use.
  const has = (path: string) => maps.filter(({ parts }) => parts.some(({ files }) => files.includes(path))).length;
  const open = Map.groupBy(maps.flatMap(({ ends }) => ends.filter(({ kind }) => kind === 'export')), ({ at, what }) => `${at.split(':')[0]} ${what}`);
  for (const map of maps) {
    map.ends = map.ends.filter(({ kind, at, what }) => kind !== 'export' || (open.get(`${at.split(':')[0]} ${what}`)!.length >= has(at.split(':')[0]!)));
    for (const part of map.parts) part.open = map.ends.filter((end) => end.kind === 'export' && end.part === part.id).map(({ what }) => what);
  }
  const errors = maps.flatMap(({ id, ends }) => ends.filter(({ kind }) => BROKEN.has(kind)).map(({ what, says, at, kind }) => `${id}: the ${kind} ${what} ${says} (${at})`));
  errors.push(...new Set(maps.flatMap(({ ends, parts }) => unsaid(ends.filter((end) => parts.some(({ id, kind }) => id === end.part && kind === 'block')), blocks)).map(({ part, what }) => `blocks/${part}/README.md says nothing about ${what}, and nobody in here uses it. Show it as code, or take it out`)));
  for (const path of Bun.spawnSync(['git', 'ls-files', 'docs/*.md', 'shared/**/*.md', 'templates/[5-8]*/*.md'], { cwd: root }).stdout.toString().split('\n').filter((one) => one && !/\.agents\/|^docs\/(research|audits|dogfood|benchmarks)\/|^docs\/(architecture|recommendation)-/.test(one)))
    if (existsSync(join(root, path))) errors.push(...gone(readFileSync(join(root, path), 'utf8'), words).map((name) => `${path} names ${name}(), which is nowhere in the code`));
  return { maps, errors };
}

/** One page that opens without a server and asks nobody for anything. */
function page(maps: Code[]) {
  const styles = ['templates/5-tanstack-start-fullstack/src/styles/tokens.css', 'shared/kit.css'].map((path) => readFileSync(join(root, path), 'utf8')).join('\n');
  const small = maps.map(({ ties, parts, ends, ...map }) => ({
    ...map,
    parts: parts.filter(({ id }) => id !== 'base').map((part) => ({ ...part, files: part.files.length, pages: undefined })),
    ends: ends.map((end) => ({ ...end, broken: BROKEN.has(end.kind) })),
    // The base is under everything, so lines to it would only hide the others.
    ties: [...Map.groupBy(ties.filter(({ from, to }) => from !== 'base' && to !== 'base'), ({ from, to }) => `${from} ${to}`).values()].map((some) => ({
      from: some[0]!.from, to: some[0]!.to, what: [...new Map(some.map(({ how, what, at }) => [`${how} ${what}`, { how, what, at }])).values()],
    })),
  }));
  const fill = { styles, maps: JSON.stringify(small).replaceAll('<', '\\u003c'), made: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) };
  return readFileSync(join(import.meta.dirname, 'map.page.html'), 'utf8').replace('/*styles*/', () => fill.styles).replace('/*maps*/[]', () => fill.maps).replace('/*made*/""', () => fill.made);
}

if (import.meta.main) {
  const { maps, errors } = look();
  const [part] = process.argv.slice(2).filter((one) => !one.startsWith('--'));
  if (part) {
    const all = (kind: 'from' | 'to') => maps.flatMap(({ ties }) => ties).filter((tie) => tie[kind] === part);
    const say = (title: string, ties: Tie[], other: 'from' | 'to') => {
      console.log(`\n${title}`);
      for (const [name, some] of Map.groupBy(ties, (tie) => tie[other])) console.log(`  ${name.padEnd(14)}${[...new Set(some.map(({ how, what }) => (how === 'calls' ? what : `${how} ${what}`)))].join(', ')}`);
    };
    say(`${part} needs`, all('from'), 'to');
    say(`${part} is used by`, all('to'), 'from');
  } else {
    await Bun.write(join(root, 'map.html'), page(maps));
    console.log(`✔ map.html: ${maps.length} projects`);
    if (process.argv.includes('--open')) Bun.spawnSync([process.platform === 'darwin' ? 'open' : 'xdg-open', join(root, 'map.html')]);
  }
  for (const error of errors) console.error(`✖ ${error}`);
  process.exit(errors.length ? 1 : 0);
}
