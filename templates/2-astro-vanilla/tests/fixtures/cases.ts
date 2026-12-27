// The fixture suite (spec section 14): each case breaks a copy of the project in one small way and names the
// command that must catch it and the message it must print. A check that never fails proves nothing.
// Run: pnpm test:fixtures [case-name…]
import { existsSync, readdirSync, readFileSync, writeFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';

export type Case = {
  name: string;
  /** What the spec's fixture table says must happen. */
  why: string;
  apply: (dir: string) => void;
  cmd: string;
  env?: Record<string, string>;
  /** fail (default): nonzero exit and output matching every pattern. pass: zero exit. */
  expect?: 'fail' | 'pass';
  output?: RegExp[];
};

const read = (dir: string, f: string) => readFileSync(join(dir, f), 'utf8');
const write = (dir: string, f: string, s: string) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), s); };
const replace = (dir: string, f: string, from: string | RegExp, to: string) => {
  const s = read(dir, f);
  const out = s.replace(from, to);
  if (out === s) throw new Error(`fixture setup: "${from}" not found in ${f}`);
  write(dir, f, out);
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- fixtures poke at arbitrary JSON
const json = (dir: string, f: string, fn: (d: any) => void) => { const d = JSON.parse(read(dir, f)); fn(d); write(dir, f, JSON.stringify(d, null, 2)); };

/** The work the cases break: the one whose text has a scene. Ids and wording come from the content, so a project can change both. */
const WORK = readdirSync('content/works').map((id) => `content/works/${id}`)
  .find((dir) => existsSync(`${dir}/hu.mdx`) && readFileSync(`${dir}/hu.mdx`, 'utf8').includes('<Scene '))!;
const HU = `${WORK}/hu.mdx`;
/** The body of a text file, after its frontmatter. */
const inBody = (pattern: string) => new RegExp(`(\\n---\\n[\\s\\S]*?)${pattern}`);
/** A drafted copy of that work: other pages can link to the original, so a draft of it would break the build. */
const draftCopy = (d: string) => {
  cpSync(join(d, WORK), join(d, 'content/works/piszkozat'), { recursive: true });
  // By frontmatter key, not by wording: the copy and its quoting change (i18n:lock rewrites the frontmatter).
  replace(d, 'content/works/piszkozat/hu.mdx', /^slug: .*$/m, 'slug: piszkozat');
  replace(d, 'content/works/piszkozat/en.mdx', /^slug: .*$/m, 'slug: draft-copy');
  for (const f of ['hu', 'en']) replace(d, `content/works/piszkozat/${f}.mdx`, /^title: .*$/m, 'title: Piszkozat');
  json(d, 'content/works/piszkozat/meta.json', (m) => (m.status = 'draft'));
};
const BUILD = 'node scripts/tokens.ts && astro build';

export const cases: Case[] = [
  {
    name: 'missing-hu-string',
    why: 'Hungarian interface string removed → missing translation, naming the key',
    apply: (d) => json(d, 'content/i18n/hu.json', (s) => delete s.email),
    cmd: 'node scripts/check-content.ts',
    output: [/content\/i18n\/hu\.json: missing translation for interface string "email"/],
  },
  {
    name: 'missing-translation-file',
    why: 'English contact page deleted → missing translation, naming the file',
    apply: (d) => rmSync(join(d, 'content/pages/contact/en.json')),
    cmd: 'node scripts/check-content.ts',
    output: [/content\/pages\/contact\/en\.json: required page "contact" is missing in en/],
  },
  {
    name: 'duplicate-slug',
    why: 'Two case studies with one Hungarian slug → slug error naming both files',
    apply: (d) => {
      cpSync(join(d, WORK), join(d, 'content/works/kopia'), { recursive: true });
      replace(d, 'content/works/kopia/en.mdx', /^slug: .*$/m, 'slug: a-copy');
    },
    cmd: 'node scripts/check-content.ts',
    output: [/content\/works\/[a-z0-9-]+\/hu\.mdx: duplicate slug in hu: same URL as content\/works\/[a-z0-9-]+\/hu\.mdx/],
  },
  {
    name: 'slug-with-dots',
    why: 'Slug with a slash or ".." → slug error naming the file',
    apply: (d) => replace(d, HU, /^slug: .*$/m, 'slug: "../masik"'),
    cmd: 'node scripts/check-content.ts',
    output: [/content\/works\/[a-z0-9-]+\/hu\.mdx.*slug/],
  },
  {
    name: 'broken-media-id',
    why: 'Unknown media id in a case study → unresolved media id, naming the file and line',
    apply: (d) => replace(d, HU, / media="[^"]+"/, ' media="nincs-ilyen-kep"'),
    cmd: 'node scripts/lint-content.ts',
    output: [/content\/works\/[a-z0-9-]+\/hu\.mdx:\d+ +unresolved media id "nincs-ilyen-kep"/],
  },
  {
    name: 'broken-share-picture',
    why: 'Unknown media id for shared links → unresolved media id, naming the setting',
    apply: (d) => json(d, 'content/site.json', (s) => (s.share = 'nincs-ilyen-kep')),
    cmd: 'node scripts/check-content.ts',
    output: [/content\/site\.json: unresolved media id "nincs-ilyen-kep" \(share\)/],
  },
  {
    name: 'broken-gallery-media',
    why: 'Unknown media id in a gallery section → unresolved media id, naming the page and the section',
    apply: (d) => json(d, 'content/pages/home/hu.json', (p) => p.sections.push({ type: 'gallery', id: 'kepek', media: ['nincs-ilyen-kep', 'nincs-masik', 'nincs-harmadik'] })),
    cmd: 'node scripts/check-content.ts',
    output: [/content\/pages\/home\/hu\.json: section "kepek": unresolved media id "nincs-ilyen-kep"/],
  },
  {
    name: 'section-order',
    why: 'Section order differs between hu.json and en.json → structure parity error',
    apply: (d) => json(d, 'content/pages/home/en.json', (p) => p.sections.reverse()),
    cmd: 'node scripts/check-content.ts',
    output: [/content\/pages\/home\/en\.json: structure parity/],
  },
  {
    name: 'stale-translation-release',
    why: 'Source changed after i18n:lock → stale translation fails in release mode',
    apply: (d) => json(d, 'content/pages/home/hu.json', (p) => { p.title += ' (új)'; }),
    cmd: 'node scripts/check-content.ts --release',
    output: [/✖ content\/pages\/home\/en\.json: stale translation of page:home/],
  },
  {
    name: 'stale-translation-dev',
    why: 'Same change outside a release → a warning only (the check passes)',
    apply: (d) => json(d, 'content/pages/home/hu.json', (p) => { p.title += ' (új)'; }),
    cmd: 'node scripts/check-content.ts',
    expect: 'pass',
    output: [/⚠ content\/pages\/home\/en\.json: stale translation/],
  },
  {
    name: 'mdx-import',
    why: '`import` statement in MDX → content lint error, naming file and line',
    apply: (d) => replace(d, HU, /\n---\n/, "\n---\nimport Evil from '../../../src/evil.js';\n"),
    cmd: 'node scripts/lint-content.ts',
    output: [/hu\.mdx:\d+ +import\/export statements are not allowed/],
  },
  {
    name: 'mdx-unknown-component',
    why: 'Unknown component in MDX → content lint error',
    apply: (d) => replace(d, HU, /\n---\n/, '\n---\n<Carousel ids={["paper-stack"]} />\n'),
    cmd: 'node scripts/lint-content.ts',
    output: [/hu\.mdx:\d+ +unknown component <Carousel>/],
  },
  {
    name: 'mdx-event-handler',
    why: 'Inline event handler on an allowed component → content lint error',
    apply: (d) => replace(d, HU, '<Scene id=', '<Scene onclick="alert(1)" id='),
    cmd: 'node scripts/lint-content.ts',
    output: [/inline event handler onclick is not allowed/],
  },
  {
    name: 'raw-html-in-markdown',
    why: 'Raw <div> in a Markdown body → content lint error, naming file and line',
    apply: (d) => write(d, 'content/works/nyers/hu.md', '---\nslug: nyers\n---\n\nSzöveg.\n\n<div class="x">nyers HTML</div>\n'),
    cmd: 'node scripts/lint-content.ts',
    output: [/content\/works\/nyers\/hu\.md:\d+ +raw HTML is not allowed/],
  },
  {
    name: 'straight-quotes-hu',
    why: 'Straight double quotes in a Hungarian body → content lint error suggesting „…”',
    apply: (d) => replace(d, HU, inBody('„([^”]+)”'), '$1"$2"'),
    cmd: 'node scripts/lint-content.ts',
    output: [/hu\.mdx:\d+ +straight double quote; use „…”/],
  },
  {
    name: 'yaml-unquoted-colon',
    why: 'Unquoted ": " in frontmatter (found while building the starter) → a clear error, not a crash',
    apply: (d) => replace(d, HU, /^title: .*$/m, 'title: Vanilla + Astro: a második fok'),
    cmd: 'node scripts/lint-content.ts',
    output: [/hu\.mdx:1 +frontmatter is not valid YAML \(quote values that contain ": "\)/],
  },
  {
    name: 'div-in-p',
    why: 'A <div> inside a <p> in a section component → HTML validation error on the built page',
    apply: (d) => replace(d, 'src/components/sections/Text.astro', '{section.paragraphs.map((p) => <p>{p}</p>)}', '{section.paragraphs.map((p) => <p><div>{p}</div></p>)}'),
    cmd: `${BUILD} && html-validate "dist/**/*.html"`,
    // browsers close the <p> before the <div>, so html-validate reports an implicit close and a stray </p>
    output: [/dist\/hu\/index\.html/, /no-implicit-close|element-permitted-content/],
  },
  {
    name: 'astro-in-lib',
    why: '`astro:content` imported in lib/ → boundary lint error',
    apply: (d) => write(d, 'lib/leak.ts', "import { getCollection } from 'astro:content';\nexport const leak = getCollection;\n"),
    cmd: 'eslint lib',
    output: [/lib\/leak\.ts/, /Astro APIs belong in src\//],
  },
  {
    name: 'engine-in-elements',
    why: 'A rendering engine imported in elements/ → boundary lint error',
    apply: (d) => write(d, 'elements/site-leak.js', "import { Renderer } from 'ogl';\nexport const r = Renderer;\n"),
    cmd: 'eslint elements',
    output: [/elements\/site-leak\.js/, /Rendering engines are imported only inside engines\/ and scenes\//],
  },
  {
    name: 'attach-shadow',
    why: 'attachShadow() in authored code → lint error',
    apply: (d) => write(d, 'elements/site-shadow.js', "export class SiteShadow extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }); } }\n"),
    cmd: 'eslint elements',
    output: [/Light DOM only/],
  },
  {
    name: 'hex-colour',
    why: 'Hex colour in a component stylesheet → stylelint error',
    apply: (d) => replace(d, 'src/components/Footer.astro', '  ul { display: flex;', '  .site-footer { color: #c00; }\n  ul { display: flex;'),
    cmd: 'stylelint "src/**/*.astro"',
    output: [/Footer\.astro/, /color-no-hex/],
  },
  {
    name: 'raw-font-size',
    why: 'Raw font size outside tokens → stylelint error',
    apply: (d) => replace(d, 'src/components/Footer.astro', '  ul { display: flex;', '  .site-footer { font-size: 13px; }\n  ul { display: flex;'),
    cmd: 'stylelint "src/**/*.astro"',
    output: [/Footer\.astro/],
  },
  {
    name: 'static-scene-import-lint',
    why: 'A scene imported statically in a shared layout → boundary lint error',
    apply: (d) => replace(d, 'src/layouts/Base.astro', "import Header from '../components/Header.astro';", "import Header from '../components/Header.astro';\nimport '../../scenes/ink-reveal/index.js';"),
    cmd: 'eslint src',
    output: [/Base\.astro/, /Scenes and engines load only through the dynamic import\(\)/],
  },
  {
    name: 'static-scene-import-isolation',
    why: 'Same mistake past the linter → asset-isolation failure on the contact page',
    // a bare `import '…/index.js'` is tree-shaken away (the module has no side effects), so use it as a layout would
    apply: (d) => replace(d, 'src/layouts/Base.astro', '  </body>', "    <script>import { mount } from '../../scenes/ink-reveal/index.js'; window.siteMount = mount;</script>\n  </body>"),
    cmd: `${BUILD} && playwright test --project=site tests/e2e/isolation.spec.ts -g /hu/kapcsolat/`,
    env: { SITE_PORT: '4499', KIT_PORT: '4498', FIXTURE: '1' },
    output: [/\/hu\/kapcsolat\/ fetches only the scene code its content names \(none\)/, /scene:ink-reveal/],
  },
  {
    name: 'static-scene-import-budget',
    why: 'Same mistake → the budget report names the scene code loading before interaction',
    apply: (d) => replace(d, 'src/layouts/Base.astro', '  </body>', "    <script>import { mount } from '../../scenes/ink-reveal/index.js'; window.siteMount = mount;</script>\n  </body>"),
    cmd: `${BUILD} && node scripts/budget.ts`,
    output: [/\/hu\/kapcsolat\/: scene or engine code loads before interaction/],
  },
  {
    name: 'stale-fact',
    why: 'A printed number that no longer matches the build → facts check names the fact, the stored and the measured value',
    apply: (d) => json(d, 'content/shared/facts.json', (f) => {
      const stale = { id: 'home-js', value: 9.9, unit: 'KB', asOf: '2026-12-21', source: 'templates/2-astro-vanilla/budgets.json', check: 'budget:home.js', label: { hu: 'JavaScript', en: 'JavaScript' } };
      f.items = [...f.items.filter((i: { id: string }) => i.id !== stale.id), stale];
    }),
    cmd: `${BUILD} && node scripts/budget.ts && node scripts/check-facts.ts --built`,
    output: [/fact "home-js" is stale: stored 9\.9, the build measures \d+\.\d \(budget:home\.js\)/],
  },
  {
    name: 'draft-excluded',
    why: 'Draft case study → absent from routes, sitemap, llms.txt and Markdown twins',
    apply: draftCopy,
    cmd: `${BUILD} && node scripts/guard.ts --dist`,
    expect: 'pass',
    output: [/✔ guard: 0 error/],
  },
  {
    name: 'draft-leak-detected',
    why: 'Draft built into the output (a preview build shipped by mistake) → output scan names it',
    apply: draftCopy,
    cmd: `${BUILD} && node scripts/guard.ts --dist`,
    env: { PUBLIC_PREVIEW: '1' },
    output: [/draft content in public output: "\/piszkozat\/"/],
  },
  {
    name: 'media-in-git',
    why: 'An image committed outside tests/fixtures/ → guard error',
    apply: (d) => cpSync(join(d, 'tests/fixtures/media/chair-catalogue.jpg'), join(d, `${WORK}/cover.jpg`)),
    cmd: 'node scripts/guard.ts',
    output: [/content\/works\/[a-z0-9-]+\/cover\.jpg: media file in git/],
  },
  {
    name: 'framework-island',
    why: 'A client:* directive without a decision record → guard error',
    apply: (d) => replace(d, 'src/components/Footer.astro', '<footer class="site-footer page">', '<footer class="site-footer page" client:load>'),
    cmd: 'node scripts/guard.ts',
    output: [/Footer\.astro: client:\* directive/],
  },
  {
    name: 'token-contrast',
    why: 'A theme colour pair under 4.5:1 → token check error',
    apply: (d) => json(d, 'tokens/semantic.tokens.json', (t) => (t.theme.paper['text-muted'].$value = '{color.paper.200}')),
    cmd: 'node scripts/tokens.ts --check',
    output: [/contrast/i, /text-muted/],
  },
  {
    name: 'page-not-weighed',
    why: 'A page that the budget never sees → an error, not "all within budget"',
    apply: (d) => write(d, 'dist/404.html', '<!doctype html><title>404</title>'),
    cmd: 'node scripts/budget.ts',
    output: [/\/hu\/: no built page to weigh/],
  },
  {
    name: 'link-to-draft-release',
    why: 'A menu item that leads to a draft → named before the release, not by a build that stops',
    apply: (d) => {
      const id = WORK.split('/').at(-1);
      json(d, 'content/shared/nav.json', (n) => n.items.push({ route: `work:${id}`, label: { hu: 'Munka', en: 'Work' } }));
      json(d, `${WORK}/meta.json`, (m) => (m.status = 'draft'));
    },
    cmd: 'node scripts/check-content.ts --release',
    output: [/content\/shared\/nav\.json: route "work:[a-z0-9-]+" has no public page in hu/],
  },
  {
    name: 'hosting-drift',
    why: 'A host config edited by hand → the hosting check names the file',
    apply: (d) => replace(d, 'public/_headers', 'X-Frame-Options: DENY', 'X-Frame-Options: SAMEORIGIN'),
    cmd: 'node scripts/hosting.ts --check',
    output: [/public\/_headers: differs from the hosting policy/],
  },
  {
    name: 'placeholder-origin',
    why: 'A placeholder origin in site.json → release check error',
    apply: (d) => json(d, 'content/site.json', (s) => (s.origin = 'https://starter.example')),
    cmd: 'node scripts/check-content.ts --release',
    output: [/origin "https:\/\/starter\.example" is a placeholder/],
  },
  {
    name: 'island-page',
    why: 'A built page hydrating a framework island that no decision record names → output scan error',
    apply: (d) => write(d, 'dist/en/island/index.html', '<!doctype html><html lang="en"><body><astro-island uid="1"></astro-island></body></html>'),
    cmd: 'node scripts/guard.ts --dist',
    output: [/hydrated framework island on \/en\/island\//],
  },
];
