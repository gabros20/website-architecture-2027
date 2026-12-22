import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContentOrThrow, type Content } from '../../lib/content.ts';
import { buildRoutes, pathFor, switchTarget, markdownTwinPath, absolute, joinPath } from '../../lib/routes.ts';

const base = loadContentOrThrow();
const work = base.works.find((w) => w.meta.status === 'published')!;
const key = `work:${work.id}`;
const segment = base.site.segments.work;
const clone = (): Content => ({ ...base, works: base.works.map((w) => ({ ...w, meta: { ...w.meta }, prose: { ...w.prose } })) });

test('every page and case study has a path per language, with trailing slash', () => {
  const routes = buildRoutes(base);
  assert.equal(pathFor(routes, 'page:home', 'hu'), '/hu/');
  assert.equal(pathFor(routes, 'page:contact', 'en'), '/en/contact/');
  for (const l of ['hu', 'en']) assert.equal(pathFor(routes, key, l), `/${l}/${segment[l]}/${work.prose[l].slug}/`);
  for (const e of routes.entries) assert.ok(e.path.endsWith('/'), e.path);
});

test('alternates are reciprocal', () => {
  const routes = buildRoutes(base);
  for (const e of routes.entries) {
    for (const [locale, path] of Object.entries(e.alternates)) {
      const twin = routes.entries.find((x) => x.path === path);
      assert.ok(twin, `${e.path} → ${path} exists`);
      assert.equal(twin.alternates[e.locale], e.path, `${path} points back to ${e.path}`);
      assert.equal(twin.locale, locale);
    }
  }
});

test('unknown route keys throw (a broken link fails the build)', () => {
  assert.throws(() => pathFor(buildRoutes(base), 'page:nope', 'hu'), /No route for page:nope/);
});

test('a case study opted out of English has no English route, alternate or broken switcher', () => {
  const content = clone();
  content.works.find((w) => w.id === work.id)!.meta.locales = ['hu'];
  const routes = buildRoutes(content);
  const hu = routes.entries.find((e) => e.key === key && e.locale === 'hu')!;
  assert.equal(routes.entries.some((e) => e.key === key && e.locale === 'en'), false);
  assert.deepEqual(Object.keys(hu.alternates), ['hu']);
  assert.equal(switchTarget(routes, hu, 'en'), `/en/${segment.en}/`, 'switcher goes to the English work index');
});

test('drafts are excluded unless preview asks for them', () => {
  const content = clone();
  content.works.find((w) => w.id === work.id)!.meta.status = 'draft';
  assert.equal(buildRoutes(content).entries.some((e) => e.key === key), false);
  assert.equal(buildRoutes(content, { includeDrafts: true }).entries.some((e) => e.key === key), true);
});

test('markdown twins and absolute URLs', () => {
  assert.equal(markdownTwinPath('/hu/'), '/hu/index.md');
  assert.equal(markdownTwinPath('/hu/kapcsolat/'), '/hu/kapcsolat.md');
  assert.equal(markdownTwinPath('/en/ladder/vanilla-and-astro/'), '/en/ladder/vanilla-and-astro.md');
  assert.equal(absolute('https://starter.example', '/hu/'), 'https://starter.example/hu/');
  assert.equal(joinPath(['hu', ''], 'always'), '/hu/');
  assert.equal(joinPath(['en', 'contact'], 'never'), '/en/contact');
});
