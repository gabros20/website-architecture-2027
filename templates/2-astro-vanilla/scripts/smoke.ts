// pnpm smoke <origin>: checks a running site against the hosting policy (lib/hosting.ts), whatever serves it:
// the root redirect, the slash policy, a real 404 per language, security and cache headers, the Markdown type
// and compression. Run it after every deploy (Vercel, Cloudflare, Netlify, a VPS) and against pnpm preview.
// usage: node scripts/smoke.ts https://example.com
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hostingPolicy, SECURITY_HEADERS, IMMUTABLE, A_DAY } from '../lib/hosting.ts';

const origin = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(origin)) {
  console.error('usage: pnpm smoke <origin>, for example pnpm smoke https://example.com');
  process.exit(2);
}
const site = JSON.parse(readFileSync(join(import.meta.dirname, '../content/site.json'), 'utf8'));
const policy = hostingPolicy(site);

let failures = 0;
const ok = (good: boolean, what: string, detail = '') => {
  if (!good) failures++;
  console.log(`${good ? '✔' : '✖'} ${what}${good || !detail ? '' : `: ${detail}`}`);
};
const get = (path: string) => fetch(`${origin}${path}`, { redirect: 'manual', headers: { 'Accept-Encoding': 'br, gzip' } });
const lang = (html: string) => html.match(/<html[^>]*\slang="([^"]+)"/)?.[1];
const missing = (h: Headers) => Object.entries(SECURITY_HEADERS).filter(([k, v]) => h.get(k) !== v).map(([k]) => k);

for (const r of policy.redirects) {
  const res = await get(r.from);
  const to = res.headers.get('location') ?? '';
  ok(res.status === r.status && new URL(to, origin).pathname === r.to, `${r.from} redirects to ${r.to} (${r.status})`, `${res.status} ${to}`);
}

for (const locale of site.locales as string[]) {
  const home = `/${locale}/`;
  const res = await get(home);
  const html = await res.text();
  ok(res.status === 200 && lang(html) === locale, `${home} is the ${locale} home page`, `${res.status} lang=${lang(html)}`);
  ok(missing(res.headers).length === 0, `${home} sends the security headers`, `missing or different: ${missing(res.headers).join(', ')}`);
  const cache = res.headers.get('cache-control') ?? '';
  ok(!cache.includes('immutable'), `${home} is revalidated, not cached for good`, cache);
  ok(/^(br|gzip|zstd)$/.test(res.headers.get('content-encoding') ?? ''), `${home} is compressed`, res.headers.get('content-encoding') ?? 'none');

  const bare = await get(`/${locale}`);
  const to = new URL(bare.headers.get('location') ?? '', origin).pathname;
  ok([301, 307, 308].includes(bare.status) && to === home, `/${locale} redirects to ${home}`, `${bare.status} ${to}`);

  const lost = await get(`/${locale}/smoke-test-missing-page/`);
  const lostHtml = await lost.text();
  ok(lost.status === 404 && lang(lostHtml) === locale, `a missing ${locale} page gets the ${locale} 404 with status 404`, `${lost.status} lang=${lang(lostHtml)}`);

  const md = await get(`/${locale}/index.md`);
  ok(md.status === 200 && (md.headers.get('content-type') ?? '').startsWith('text/markdown'), `/${locale}/index.md is served as Markdown`, `${md.status} ${md.headers.get('content-type')}`);

  if (locale === site.defaultLocale) {
    const asset = html.match(/href="(\/_astro\/[^"]+\.css)"/)?.[1];
    ok(Boolean(asset), 'the home page links a hashed stylesheet');
    if (asset) {
      const a = await get(asset);
      ok([IMMUTABLE, A_DAY].includes(a.headers.get('cache-control') ?? ''), `${asset} is cached`, a.headers.get('cache-control') ?? 'none');
      ok(/^(br|gzip|zstd)$/.test(a.headers.get('content-encoding') ?? ''), `${asset} is compressed`, a.headers.get('content-encoding') ?? 'none');
    }
  }
}

const root404 = await get(`/smoke-test-missing-page/`);
ok(root404.status === 404, 'a missing page outside the languages gets a 404', String(root404.status));
// A tab that is older than the last deployment asks for files that are gone. If the browser keeps that answer for a
// year, the page stays broken after a rollback too.
const gone = await get('/_astro/smoke-test-gone.js');
const kept = gone.headers.get('cache-control') ?? '';
ok(gone.status === 404 && !/immutable|max-age=\d{6,}/.test(kept), 'a hashed file that is gone is not remembered for long', `${gone.status} ${kept}`);
const noTwin = await get(`/${site.defaultLocale}/smoke-test-missing-page.md`);
ok(noTwin.status === 404 && (noTwin.headers.get('content-type') ?? '').startsWith('text/html'), 'a missing Markdown page gets the 404 as HTML', `${noTwin.status} ${noTwin.headers.get('content-type')}`);
const llms = await get('/llms.txt');
ok(llms.status === 200, '/llms.txt is served', String(llms.status));

console.log(failures ? `✖ smoke: ${failures} check(s) failed on ${origin}` : `✔ smoke: ${origin} serves the hosting policy`);
process.exit(failures ? 1 : 0);
