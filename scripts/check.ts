// bun run check: the repo itself, in under a second. Manifest and folders agree, and no Markdown link is dead.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { look } from './blocks.ts';
import { look as lookAtAudit } from './audit.ts';
import { look as lookAtMap } from './map.ts';
import { look as lookAtTasks } from './tasks.ts';
import { blocksIn, coverList, inPicture } from './cover.ts';
import { named, root, templates } from './lib.ts';

const errors: string[] = [];

const dirs = readdirSync(join(root, 'templates'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
for (const d of dirs) if (!templates.some((t) => t.id === d)) errors.push(`templates/${d} is not in templates.json`);
for (const t of templates) {
  if (!dirs.includes(t.id)) errors.push(`templates.json names ${t.id}, but the folder is missing`);
  // A service without pages has no design.
  for (const f of ['AGENTS.md', 'README.md', ...(t.shared?.includes('service') ? [] : ['DESIGN.md'])]) if (!existsSync(join(root, 'templates', t.id, f))) errors.push(`templates/${t.id} has no ${f}`);
}

// Nothing younger than three days gets installed. bun counts in seconds and pnpm in minutes.
for (const [file, line] of [...dirs.map((d) => existsSync(join(root, 'templates', d, 'pnpm-lock.yaml')) ? [`templates/${d}/pnpm-workspace.yaml`, 'minimumReleaseAge: 4320'] : [`templates/${d}/bunfig.toml`, 'minimumReleaseAge = 259200']), ['bunfig.toml', 'minimumReleaseAge = 259200'], ['site/bunfig.toml', 'minimumReleaseAge = 259200']] as const)
  if (!existsSync(join(root, file!)) || !(await Bun.file(join(root, file!)).text()).split('\n').includes(line!)) errors.push(`${file} has to say "${line}"`);

// A tiny duration on everything looks like "no transitions" and is the opposite: each property of each element gets one.
for (const path of ['shared/kit.css', 'templates/2-astro-vanilla/styles/overrides.css'])
  if (/transition-duration: 0\.\d+ms/.test(await Bun.file(join(root, path)).text())) errors.push(`${path}: with reduced motion write "transition: none"`);

// An image is built without the tests, and Next.js checks every file there is. `bun run images` would say so too, much later.
for (const path of new Bun.Glob('{shared,templates}/**/{src,scripts}/**/*.{ts,tsx}').scanSync({ cwd: root }))
  if (!/node_modules|2-astro-vanilla|\/tests\//.test(path) && /\bfrom ["'](?:\.\.?\/)+(?:[\w-]+\/)*tests\//.test(await Bun.file(join(root, path)).text())) errors.push(`${path} takes something from the tests, which are not in an image`);

// Everything that points to a person or a team waits for a plain "for update" on their row, and two can wait for each
// other. Suspending somebody needs that: a login that is being written has to end first.
for (const path of new Bun.Glob('{shared,templates}/**/src/**/*.server.ts').scanSync({ cwd: root }))
  if (!/node_modules|staff\/store\.server\.ts$/.test(path) && /\.from\((?:user|teams)\)[^;]*\.for\("update"\)/.test(await Bun.file(join(root, path)).text())) errors.push(`${path}: lock a person or a team with for("no key update")`);

// Whoever copies a template has to know where it stops, how to go on, and that it is theirs now.
const yours = await Bun.file(join(root, 'shared/yours.md')).text();
for (const { id } of templates) {
  const [readme, guide] = await Promise.all(['README.md', 'AGENTS.md'].map((f) => Bun.file(join(root, 'templates', id, f)).text()));
  for (const head of ['## Where it stops', '## Build on it']) if (!readme!.includes(`\n${head}\n\n- `)) errors.push(`templates/${id}/README.md says nothing under "${head}"`);
  if (!readme!.includes('\n- **Keep:** ')) errors.push(`templates/${id}/README.md does not say what to keep`);
  // Whoever has chosen wrong should see it here and not after a month.
  if (!/\n- \*\*Take another one when\*\* [^]*?`\d-[a-z-]+`/.test(readme!)) errors.push(`templates/${id}/README.md doesn't say when to take another template ("- **Take another one when** …")`);
  if (!guide!.includes(yours)) errors.push(`templates/${id}/AGENTS.md differs from shared/yours.md`);
}

// Who hears what people write: every setting that the page names has to be one, and every key of a provider has to be on it.
{
  const page = await Bun.file(join(root, 'shared/ai/PROVIDERS.md')).text();
  const settings = (await Promise.all(templates.filter(({ id }) => /^[678]-/.test(id)).map(({ id }) => Bun.file(join(root, 'templates', id, '.env.example')).text()))).join('\n');
  const known = new Set([...settings.matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)].map(([, name]) => name!));
  for (const [, name] of page.matchAll(/`([A-Z][A-Z0-9]*_[A-Z0-9_]+)`/g)) if (!known.has(name!)) errors.push(`shared/ai/PROVIDERS.md names ${name}, which is no setting`);
  // These open something else than a model, a voice or a search.
  const others = new Set(['MAIL_KEY', 'API_KEY', 'SANDBOX_KEY', 'E2B_API_KEY', 'GITHUB_APP_KEY', 'MODEL_KEY', 'VOICE_KEY', 'SPEECH_KEY', 'CALL_KEY']);
  for (const name of known) if (name.endsWith('_KEY') && !others.has(name) && !page.includes(`\`${name}\``)) errors.push(`shared/ai/PROVIDERS.md doesn't say who hears what with ${name}`);
}

// The same for each block, and what it brings is written from its code.
{
  const { errors: wrong, old } = await look();
  errors.push(...wrong);
  for (const [path] of old) errors.push(`${path.slice(root.length + 1)} is older than the code of the blocks: bun scripts/blocks.ts`);
}

// What is tied together by a name only leads somewhere: jobs, settings, tables, addresses, and the code that documents name.
errors.push(...lookAtMap().errors);

// The board: its cards make sense, and the page says the same.
{
  const { errors: wrong, fresh } = lookAtTasks();
  errors.push(...wrong);
  if (fresh) errors.push('docs/tasks.md is older than docs/tasks.json: bun run tasks');
}

// Every address that answers somebody from outside stands in docs/doors.md, with who could want what there.
{
  const doors = await Bun.file(join(root, 'docs/doors.md')).text();
  const ours = new Set<string>();
  for (const path of new Bun.Glob('templates/*/src/routes/{api,\\[.\\]well-known}/**/*.ts').scanSync({ cwd: root }))
    ours.add(path.replace(/^.*?src\/routes|(\/index)?\.ts$/g, '').replaceAll('[.]', '.'));
  for (const path of new Bun.Glob('templates/*/src/app/**/route.ts').scanSync({ cwd: root })) ours.add(path.replace(/^.*?src\/app|\/route\.ts$/g, ''));
  for (const file of ['app.ts', 'main.ts', 'features/channels/telegram.server.ts', 'features/channels/slack.server.ts'])
    for (const [, path] of (await Bun.file(join(root, 'templates/8-agent-service/src', file)).text()).matchAll(/"(\/(?:v1|health|chat|channels)[\w/:.]*)"/g)) ours.add(path!);
  for (const path of new Bun.Glob('shared/fullstack/blocks/*/README.md').scanSync({ cwd: root }))
    for (const [, at] of (/^\| Addresses \|(.*)$/m.exec(await Bun.file(join(root, path)).text())?.[1] ?? '').matchAll(/`([^`]+)`/g)) ours.add(at!);
  for (const path of ours) if (!doors.includes(`\`${path}\``)) errors.push(`docs/doors.md: nothing about ${path}`);
  if (ours.size < 40) errors.push(`docs/doors.md: only ${ours.size} addresses were found, so something looks in the wrong place`);
}

// The audit: every result belongs to a check, has its evidence, and what is open has a next step.
errors.push(...lookAtAudit().errors);

// Every document that git knows, except skills from other people. A path from the root, like /_specimen, is a page and not a file.
const docs = Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '*.md'], { cwd: root }).stdout.toString().split('\n').filter((f) => f && !/(^|\/)\.(agents|claude)\/skills\//.test(f));
if (docs.length < 50) errors.push(`only ${docs.length} documents were found, so the search for dead links looks in the wrong place`);
for (const doc of docs) {
  if (!existsSync(join(root, doc))) continue;
  const text = (await Bun.file(join(root, doc)).text()).replace(/```[\s\S]*?```/g, '');
  for (const [, link] of text.matchAll(/\]\((?!https?:|mailto:|#|\/)([^)#\s]+)(?=[)#]| ")/g))
    if (!existsSync(join(root, dirname(doc), decodeURI(link!)))) errors.push(`${doc}: dead link ${link}`);
}

// The wiki: every page is listed, dated and opens with its conclusion, and every S and D number exists.
const wiki = async (f: string) => (await Bun.file(join(root, 'wiki', f)).text()).replace(/```[\s\S]*?```/g, '');
const index = await wiki('README.md');
const known = new Set([
  ...[...(await wiki('sources.md')).matchAll(/^\| (S\d+) \|/gm)].map((m) => m[1]),
  ...[...(await wiki('decisions.md')).matchAll(/^## (D\d+)\./gm)].map((m) => m[1]),
]);
for (const page of new Bun.Glob('**/*.md').scanSync(join(root, 'wiki'))) {
  const text = await wiki(page);
  if (page !== 'README.md') {
    const updated = /^updated: (\d{4}-\d\d-\d\d)$/m.exec(text)?.[1];
    if (!updated) errors.push(`wiki/${page} has no "updated: YYYY-MM-DD"`);
    if (!index.split('\n').some((l) => l.includes(`](${page})`) && l.includes(updated ?? '-'))) errors.push(`wiki/README.md does not list ${page} with its date ${updated}`);
    if (!/^\*\*In short:\*\*/m.test(text)) errors.push(`wiki/${page} does not open with "**In short:**"`);
    const review = /^review: (\S+)$/m.exec(text)?.[1];
    if (review && review < new Date().toISOString().slice(0, 10)) console.warn(`! wiki/${page} was due for a review on ${review}`);
    for (const [id] of text.matchAll(/\b[SD]\d+\b/g)) if (!known.has(id)) errors.push(`wiki/${page}: ${id} does not exist`);
  }
}

// A start command shown on a page or in a document has to name one template.
for (const f of Bun.spawnSync(['git', 'grep', '-lE', 'bun run new [a-z0-9]', '--', '*.md', '*.html', '*.tsx', '*.astro', '*.json', ':!bench'], { cwd: root }).stdout.toString().split('\n').filter(Boolean))
  for (const [, name] of (await Bun.file(join(root, f)).text()).matchAll(/bun run new ([a-z0-9][\w-]*)/g))
    if (!named(name)) errors.push(`${f}: "bun run new ${name}" does not name one template`);

// Figures of our own benchmarks on a page have to be the measured ones.
const bench = (id: string) => Bun.file(join(root, 'bench', id, 'results.json')).json();
const [single, next, link, islands, vite, chat, steps] = await Promise.all(['single-html', 'nextjs-fullstack', 'data-link', 'nextjs-islands', 'vite-react', 'ai-chat', 'agent-steps'].map(bench));
const [start, twin] = ['TanStack Start', 'Next.js'].map((app) => next.weight[app]['/tools']);
for (const [page, row] of [
  ['0-single-html/public/index.html', `"${single.page.plain.brotli} KB", "${single.page.react.brotli} KB"`],
  ['5-tanstack-start-fullstack/src/routes/index.tsx', `"${Math.round(start.js)} KB", "${Math.round(twin.js)} KB"`],
  ['5-tanstack-start-fullstack/src/routes/index.tsx', `"${start.requests}", "${twin.requests}"`],
  ['5-tanstack-start-fullstack/src/routes/index.tsx', `about ${Math.round(twin.js - start.js)} KB`],
  ['5-nextjs-fullstack/src/app/[lang]/page.tsx', `"${Math.round(twin.js)} KB", "${Math.round(start.js)} KB"`],
  ['5-nextjs-fullstack/src/app/[lang]/page.tsx', `"${twin.requests}", "${start.requests}"`],
  ['5-nextjs-fullstack/src/app/[lang]/page.tsx', `about ${Math.round(twin.js - start.js)} KB`],
  ...['mini', 'trpc', 'orpc', 'effect'].map((id) => ['4-react-spa/src/routes/index.tsx', `"${link.kb[id].form} KB"`]),
  ...(['/how-lending-works', '/plan'] as const).map((path) => {
    const [ours, theirs] = ['Astro', 'Next.js'].map((app) => islands.weight[app][path].js);
    return ['3-astro-react-islands/src/pages/index.astro', `ours: "${ours < 1 ? ours : Math.round(ours)} KB", next: "${Math.round(theirs)} KB"`];
  }),
  ['6-ai-chat/src/routes/index.tsx', `own: ${chat.kb.own.brotli}, sdk: ${chat.kb.sdk.brotli}`],
  ['6-ai-chat/src/routes/index.tsx', `about ${Math.round(chat.kb.sdk.brotli - chat.kb.own.brotli)}\\u00A0KB`],
  ['7-ai-agents/src/routes/index.tsx', `ours: ${Math.round(steps.msPerStep.ours.median)}, loop: ${steps.msPerStep.loop.median} }`],
  ['7-ai-agents/src/routes/index.tsx', `queries = ${steps.queriesPerStep};`],
  ...[vite.lines.plain, vite.lines.react].map((lines) => ['1-vite-vanilla/index.html', `>${lines}</td>`]),
  ...['en', 'hu'].flatMap((lang) =>
    [['why.jsPlain', vite.js.plain], ['why.jsReact', vite.js.react]].map(([key, kb]) => [`1-vite-vanilla/src/words/home.${lang}.ts`, `"${key}": "${lang === 'hu' ? String(kb).replace('.', ',') : kb} KB"`]),
  ),
] as [string, string][])
  if (!(await Bun.file(join(root, 'templates', page)).text()).includes(row)) errors.push(`templates/${page} should say ${row}: that is what bench/ measured`);

// "Test: name" under a claim on a page names a test that exists.
const claims: [string, RegExp][] = [
  ['0-single-html/public/index.html', /^ *\["\w+", "([^"]+)"/gm],
  ['1-vite-vanilla/index.html', /\{\{safe\.test\}\} <span lang="en">([^<]+)</g],
  ['3-astro-react-islands/src/pages/index.astro', /^ *tested\("([^"]+)"\)/gm],
  ['4-react-spa/src/routes/index.tsx', /^ *\["\w+", "([^"]+)"\],?$/gm],
  ['5-tanstack-start-fullstack/src/routes/index.tsx', /^ *\["\w+", "([^"]+)"\],?$/gm],
  ['5-nextjs-fullstack/src/app/[lang]/page.tsx', /^ *\["\w+", "([^"]+)"\],?$/gm],
  ['6-ai-chat/src/routes/index.tsx', /^ *\["\w+", "([^"]+)"\],?$/gm],
  ['7-ai-agents/src/routes/index.tsx', /^ *\["\w+", "([^"]+)"\],?$/gm],
];
for (const [page, line] of claims) {
  const dir = join(root, 'templates', page.split('/')[0]!);
  const tests = await Promise.all([...new Bun.Glob('{src,tests,server}/**/*.{test,spec}.{ts,tsx}').scanSync(dir)].map((f) => Bun.file(join(dir, f)).text()));
  const text = await Bun.file(join(root, 'templates', page)).text();
  const list = page.startsWith('1-') ? text : (/^ *const proofs = \[$[^]*?^ *\]/im.exec(text)?.[0] ?? '');
  const names = [...list.matchAll(line)].map((m) => m[1]!);
  if (!names.length) errors.push(`templates/${page} names no tests, or scripts/check.ts no longer finds them`);
  for (const name of names) if (!tests.some((t) => t.includes(name))) errors.push(`templates/${page} names the test "${name}", which does not exist`);
}

// The README and the skill help to choose, and the first yes decides. So both ask in the same order, about every template.
{
  const [readme, skill] = await Promise.all(['README.md', 'skills/web-templates/SKILL.md'].map(async (f) => {
    const rows = (await Bun.file(join(root, f)).text()).split('\n').filter((line) => /^\|.*\?/.test(line) || line.startsWith('| None of these'));
    return rows.flatMap((line) => line.match(/`(\d-[a-z-]+)`/)?.[1] ?? []).join(', ');
  }));
  if (readme !== skill) errors.push(`README.md and the skill ask in a different order:\n    ${readme}\n    ${skill}`);
  for (const { id } of templates) if (!readme!.split(', ').includes(id)) errors.push(`README.md doesn't help to choose ${id}`);
}

// The picture at the top of the README shows every template and every block, and the small staircase on the demo pages every template.
{
  const blocks = blocksIn(await Bun.file(join(root, 'docs/blocks.md')).text()).map(({ name }) => name);
  if ((await Bun.file(coverList).text()).trim() !== inPicture(blocks)) errors.push('docs/assets/cover-*.png shows other templates or blocks than there are: bun run cover');
  const columns = (await Bun.file(join(root, 'shared/explain.css')).text()).match(/var\(--b\w+, var\(--bar\)\)/g)?.length;
  if (columns !== templates.length) errors.push(`shared/explain.css draws ${columns} columns for ${templates.length} templates, and so does templates/0-single-html`);
}

// The door for browsers is written once, in the agent service. Full-stack projects get it with a block.
{
  const [ours, theirs] = await Promise.all(['templates/8-agent-service/src/front.ts', 'shared/fullstack/blocks/agents/files/src/features/agents/front.ts'].map((f) => Bun.file(join(root, f)).text()));
  if (ours !== theirs) errors.push('shared/fullstack/blocks/agents: its front.ts differs from templates/8-agent-service/src/front.ts');
}

// The agent service has no pages: what is said about it is a page of the index.
{
  const { service } = (await import(join(root, 'site/words/service.en.ts'))) as { service: { safe: { list: string[][] } } };
  const dir = join(root, 'templates/8-agent-service');
  const tests = await Promise.all([...new Bun.Glob('{src,tests,teams,watch}/**/*.test.ts').scanSync(dir)].map((f) => Bun.file(join(dir, f)).text()));
  for (const [, name] of service.safe.list) if (!tests.some((t) => t.includes(`"${name}"`))) errors.push(`site/words/service.en.ts names the test "${name}", which does not exist`);
}

if (Bun.spawnSync([process.execPath, 'scripts/sync.ts', '--check'], { cwd: root, stderr: 'inherit' }).exitCode) errors.push('shared files drifted');

for (const e of errors) console.error(`✖ ${e}`);
if (errors.length) process.exit(1);
console.log(`✔ repo: ${templates.length} templates, ${docs.length} documents`);
