// Prerender lab: checks the one case Playwright cannot see. Chrome turns prerendering off whenever DevTools is
// attached (PrerenderingDisabledByDevTools), so this runs plain headless Chrome with no automation attached.
//
// It copies dist/ twice: once with a speculation rule that prerenders the work index at once, once with no
// speculation at all. In each copy the CSP comes out and a probe goes first in <head>: every frame, it records
// the first heading word's opacity, the arrival state and whether a view transition runs, then posts this to
// the lab server. The home page clicks the header link to the work index after 2.5 s.
//
// Passes when, with and without prerender: a view transition ran, the arrival is "site", the heading is
// hidden in every frame of the transition, data-arrived comes only after it, and the heading's opacity only
// ever rises (one entrance, never two).
//
// Usage: pnpm build && node tests/manual/prerender-lab.ts   (CHROME=/path/to/chrome to choose the browser)
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { spawn } from 'node:child_process';

type Frame = [number, [number, string, string, string] | null];
type Report = { path: string; prerenderingAtStart: boolean; activationStart: number; vt: boolean | null; frames: Frame[] };

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const target = '/hu/munkak/';

const probe = `(() => {
  const nav = () => performance.getEntriesByType('navigation')[0];
  const R = { path: location.pathname, prerenderingAtStart: !!document.prerendering, vt: null, frames: [] };
  addEventListener('pagereveal', (e) => { R.vt = !!e.viewTransition; });
  const t = () => Math.round(performance.now());
  const state = () => {
    const w = document.querySelector('main h1 .word');
    if (!w) return null;
    const r = document.documentElement;
    return [+getComputedStyle(w).opacity, r.dataset.arrival ?? '', r.hasAttribute('data-arrived') ? 'A' : '-', r.matches(':active-view-transition') ? 'VT' : ''];
  };
  let last = '', sent = false;
  const send = () => { if (sent) return; sent = true; R.activationStart = Math.round(nav().activationStart); navigator.sendBeacon('/__report', JSON.stringify(R)); };
  const tick = () => {
    const s = state(), k = JSON.stringify(s);
    if (k !== last) R.frames.push([t(), s]);
    last = k;
    if (t() - (nav().activationStart || 0) < 2500) requestAnimationFrame(tick); else send();
  };
  requestAnimationFrame(tick);
  if (location.pathname === '/hu/' && location.search === '?go') setTimeout(() => document.querySelector('header a[href="${target}"]').click(), 2500);
})();`;

function prepare(dir: string, rules: string | null) {
  cpSync('dist', dir, { recursive: true });
  for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'))) {
    const path = join(dir, file);
    const html = readFileSync(path, 'utf8')
      .replace(/<meta http-equiv="content-security-policy" content="[^"]*">/, '')
      .replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>${probe}</script>`)
      .replace(/<script type="speculationrules">.*?<\/script>/s, rules ? `<script type="speculationrules">${rules}</script>` : '');
    writeFileSync(path, html);
  }
}

const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };

async function run(label: string, rules: string | null): Promise<Report> {
  const dir = mkdtempSync(join(tmpdir(), 'prlab-'));
  const profile = mkdtempSync(join(tmpdir(), 'prlab-profile-'));
  prepare(dir, rules);
  let report: Report | undefined;
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c)).on('end', () => {
        const r = JSON.parse(body) as Report;
        if (r.path === target) report = r;
        res.writeHead(204).end();
      });
      return;
    }
    const path = join(dir, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
    try {
      res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as { port: number };
  const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1280,800', `http://127.0.0.1:${port}/hu/?go`], { stdio: 'ignore' });
  for (let waited = 0; !report && waited < 15000; waited += 250) await new Promise((r) => setTimeout(r, 250));
  browser.kill();
  server.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(profile, { recursive: true, force: true });
  if (!report) throw new Error(`${label}: no report from ${target} (is Chrome at ${chrome}?)`);
  return report;
}

function check(label: string, r: Report, wantPrerender: boolean): string[] {
  const problems: string[] = [];
  const frames = r.frames.filter((f): f is [number, NonNullable<Frame[1]>] => f[1] !== null);
  if (r.prerenderingAtStart !== wantPrerender) problems.push(`prerendered: ${r.prerenderingAtStart}, expected ${wantPrerender}`);
  if (!r.vt) problems.push('no view transition ran');
  if (frames.some(([, s]) => s[1] !== 'site')) problems.push('arrival not classified as site');
  if (frames.some(([, s]) => s[3] === 'VT' && s[0] > 0)) problems.push('heading visible during the transition');
  if (frames.some(([, s]) => s[3] === 'VT' && s[2] === 'A')) problems.push('arrived before the transition finished');
  if (frames.some(([, s], i) => i > 0 && s[0] < frames[i - 1][1][0] - 0.01)) problems.push('heading opacity went down: it animated twice');
  if (frames.at(-1)?.[1][0] !== 1) problems.push('heading not fully shown at the end');
  const vtEnd = frames.find(([, s]) => s[3] !== 'VT')?.[0] ?? 0;
  console.log(`${label}: prerendered ${r.prerenderingAtStart}, activationStart ${r.activationStart} ms, transition ${r.vt}, ${frames.length} frames, entrance from ${vtEnd} to ${frames.at(-1)?.[0]} ms`);
  return problems.map((p) => `${label}: ${p}`);
}

const problems = [
  ...check('with prerender', await run('with prerender', `{"prerender":[{"source":"list","urls":["${target}"],"eagerness":"immediate"}]}`), true),
  ...check('without prerender', await run('without prerender', null), false),
];
for (const p of problems) console.error(`✖ ${p}`);
console.log(problems.length ? `✖ prerender lab: ${problems.length} problem(s)` : '✔ prerender lab: one entrance, after the transition, with and without prerender');
process.exit(problems.length ? 1 : 0);
